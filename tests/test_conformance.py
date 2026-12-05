"""
Automated Conformance & Security Tests (QA-360-01).

Covers:
  - SEC-012-01: Fail-closed internal service token verification (503 unset, 401 invalid, 200 valid).
  - ARC-012-01: Local-first Ollama provider defaults (qwen3.5:4b, qwen3-embedding:0.6b, 1024d)
                with zero GEMINI_API_KEY dependency and strict dimension mismatch rejection.
  - ARC-011-01: Separate SQLite vector store adapter (1024d enforcement, fail-closed ACL
                allowed_document_ids pre-filtering, document deletion, cross-store reconciliation,
                and honest sqlite_vec_loaded reporting).
  - OCR-360-01: Integrated Hybrid OCR v5.4.0 signature selection (Persian/Latin digits) & raw SHA-256.
"""

from __future__ import annotations

import hashlib
import os
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src" / "ai"))

from env_loader import is_sqlite_vec_required, load_dotenv_if_present  # noqa: E402
from ocr.pdf_ocr_hybrid import (  # noqa: E402
    VERSION as OCR_VERSION,
    _select_signature_code,
    compute_file_sha256,
    get_ocr_engine_profile,
)
from providers import (  # noqa: E402
    EmbeddingDimensionError,
    OllamaEmbeddingProvider,
    get_default_providers,
)
from service_auth import verify_internal_service_token  # noqa: E402
from vector_store import SqliteVecVectorStore, VectorChunkRecord  # noqa: E402


class TestSec01201FailClosedAuth(unittest.TestCase):
    def test_unset_configured_token_fails_closed_503(self) -> None:
        res = verify_internal_service_token(provided_token="anything", configured_token="")
        self.assertFalse(res.allowed)
        self.assertEqual(res.status_code, 503)

    def test_missing_header_fails_closed_401(self) -> None:
        res = verify_internal_service_token(provided_token=None, configured_token="secret-token-123")
        self.assertFalse(res.allowed)
        self.assertEqual(res.status_code, 401)

    def test_wrong_header_fails_closed_401(self) -> None:
        res = verify_internal_service_token(provided_token="wrong-token", configured_token="secret-token-123")
        self.assertFalse(res.allowed)
        self.assertEqual(res.status_code, 401)

    def test_valid_header_succeeds_200(self) -> None:
        res = verify_internal_service_token(provided_token="secret-token-123", configured_token="secret-token-123")
        self.assertTrue(res.allowed)
        self.assertEqual(res.status_code, 200)


class TestArc01201LocalOllamaDefaults(unittest.TestCase):
    def test_defaults_require_zero_gemini_key(self) -> None:
        old_key = os.environ.pop("GEMINI_API_KEY", None)
        try:
            embedder, generator, profile = get_default_providers()
            self.assertEqual(profile.provider, "ollama")
            self.assertEqual(generator.model_name, "qwen3.5:4b")
            self.assertEqual(embedder.model_name, "qwen3-embedding:0.6b")
            self.assertEqual(embedder.expected_dimensions, 1024)
            self.assertEqual(profile.dimensions, 1024)
        finally:
            if old_key is not None:
                os.environ["GEMINI_API_KEY"] = old_key

    def test_dimension_mismatch_rejected(self) -> None:
        embedder = OllamaEmbeddingProvider(dimensions=1024)
        with self.assertRaises(EmbeddingDimensionError):
            embedder.validate_vector([0.1] * 768)
        valid = embedder.validate_vector([0.5] * 1024)
        self.assertEqual(len(valid), 1024)


class TestArc01101SeparateVectorStore(unittest.TestCase):
    def _unit_vec(self, index: int, dims: int = 1024) -> list[float]:
        vec = [0.0] * dims
        vec[index] = 1.0
        return vec

    def test_acl_filtering_deletion_and_reconciliation(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            db_path = Path(tmpdir) / "vectors.sqlite"
            store = SqliteVecVectorStore(db_path=db_path, dimensions=1024)
            try:
                # Reject incompatible 768d vector
                bad_rec = VectorChunkRecord(
                    project_id=10,
                    document_id=1,
                    version_id=1,
                    chunk_id=101,
                    chunk_index=0,
                    access_scope="Project",
                    source_sha256="a" * 64,
                    content="Bad dim chunk",
                    embedding=[0.1] * 768,
                )
                with self.assertRaises(EmbeddingDimensionError):
                    store.upsert_chunks([bad_rec])

                # Upsert two 1024d chunks across two documents
                rec1 = VectorChunkRecord(
                    project_id=10,
                    document_id=1,
                    version_id=1,
                    chunk_id=101,
                    chunk_index=0,
                    access_scope="Project",
                    source_sha256="1" * 64,
                    content="Authorized contract milestone document",
                    embedding=self._unit_vec(0),
                )
                rec2 = VectorChunkRecord(
                    project_id=10,
                    document_id=2,
                    version_id=1,
                    chunk_id=102,
                    chunk_index=0,
                    access_scope="Personal",
                    source_sha256="2" * 64,
                    content="Restricted executive personal note",
                    embedding=self._unit_vec(0),  # identical similarity to prove ACL blocks it!
                )
                written = store.upsert_chunks([rec1, rec2])
                self.assertEqual(written, 2)

                # Fail closed when allowed_document_ids is empty
                empty_hits = store.search_authorized(
                    project_id=10,
                    query_embedding=self._unit_vec(0),
                    allowed_document_ids=[],
                )
                self.assertEqual(empty_hits, [])

                # Restricted doc #2 must NEVER leak when only doc #1 is allowed
                hits = store.search_authorized(
                    project_id=10,
                    query_embedding=self._unit_vec(0),
                    allowed_document_ids=[1],
                )
                self.assertEqual(len(hits), 1)
                self.assertEqual(hits[0]["documentId"], 1)
                self.assertEqual(hits[0]["dimensions"], 1024)

                # Reconciliation removes orphaned doc #2 when SQL Server only has {1}
                removed = store.reconcile_with_authorized_ids(project_id=10, valid_document_ids={1})
                self.assertEqual(removed, 1)

                # Delete remaining doc #1
                deleted = store.delete_by_document(project_id=10, document_id=1)
                self.assertEqual(deleted, 1)

                stats = store.get_stats()
                self.assertEqual(stats["chunk_count"], 0)
                self.assertEqual(stats["dimensions"], 1024)
                # Honest reporting: never claim sqlite-vec if extension is not loaded
                if not stats["sqlite_vec_loaded"]:
                    self.assertNotEqual(stats["store_type"], "sqlite-vec")
            finally:
                store.close()

    def test_require_sqlite_vec_fails_closed_and_env_loader_works(self) -> None:
        # PR #10 / Codex P2: REQUIRE_SQLITE_VEC defaults to True (fail-closed) when unset
        self.assertTrue(is_sqlite_vec_required({}))
        self.assertTrue(is_sqlite_vec_required({"REQUIRE_SQLITE_VEC": "true"}))
        self.assertFalse(is_sqlite_vec_required({"REQUIRE_SQLITE_VEC": "false"}))

        with tempfile.TemporaryDirectory() as tmpdir:
            env_file = Path(tmpdir) / ".env"
            env_file.write_text(
                "# comment\nREQUIRE_SQLITE_VEC=true\nVECTOR_DB_PATH=\"custom/vec.sqlite\"\n",
                encoding="utf-8",
            )
            env_map: dict[str, str] = {"VECTOR_DB_PATH": "already/exported.sqlite"}
            loaded = load_dotenv_if_present(env_path=env_file, environ=env_map)
            self.assertEqual(loaded, env_file)
            self.assertEqual(env_map["REQUIRE_SQLITE_VEC"], "true")
            # Explicit exported env var must not be overwritten by .env
            self.assertEqual(env_map["VECTOR_DB_PATH"], "already/exported.sqlite")

            # Verify fail-closed behavior when sqlite_vec is unavailable
            try:
                import sqlite_vec  # type: ignore[import-not-found]  # noqa: F401
                has_sqlite_vec = True
            except Exception:
                has_sqlite_vec = False

            if not has_sqlite_vec:
                with self.assertRaises(RuntimeError):
                    SqliteVecVectorStore(
                        db_path=Path(tmpdir) / "strict.sqlite",
                        dimensions=1024,
                        require_sqlite_vec=True,
                    )
            else:
                strict_store = SqliteVecVectorStore(
                    db_path=Path(tmpdir) / "strict.sqlite",
                    dimensions=1024,
                    require_sqlite_vec=True,
                )
                try:
                    self.assertTrue(strict_store.sqlite_vec_loaded)
                    self.assertEqual(strict_store.get_stats()["store_type"], "sqlite-vec")
                finally:
                    strict_store.close()


class TestOcr36001HybridOcrHelpers(unittest.TestCase):
    def test_profile_and_signature_selection(self) -> None:
        profile = get_ocr_engine_profile()
        self.assertEqual(profile["version"], OCR_VERSION)
        self.assertEqual(profile["version"], "5.4.0")

        code, reason = _select_signature_code(
            [
                ("۴۷۹۰۶", 88.0),
                ("47906", 81.0),
            ]
        )
        self.assertEqual(code, "47906")
        self.assertEqual(reason, "consensus")

        single_code, single_reason = _select_signature_code([("91234", 91.0)])
        self.assertEqual(single_code, "91234")
        self.assertEqual(single_reason, "single_high_confidence")

    def test_raw_file_sha256(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            sample = Path(tmpdir) / "sample.bin"
            payload = b"synthetic-persian-pdf-bytes-\xd8\xb3\xd9\x84\xd8\xa7\xd9\x85"
            sample.write_bytes(payload)
            expected = hashlib.sha256(payload).hexdigest()
            self.assertEqual(compute_file_sha256(sample), expected)


if __name__ == "__main__":
    unittest.main()
