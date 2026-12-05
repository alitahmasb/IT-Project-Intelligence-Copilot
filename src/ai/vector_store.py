"""
Physically Separate Vector Store Interface & SQLite + sqlite-vec Local Adapter (ADR-011 / ARC-011-01).

Security & Architecture invariants:
  - Stored in a physically separate SQLite database (never co-located with SQL Server business tables).
  - Preserves stable SQL Server identifiers (project_id, document_id, version_id, chunk_id)
    and lineage metadata (source_sha256, model_name, model_version, dimensions, chunking_profile).
  - Enforces Authorization First: search_authorized() requires explicit `allowed_document_ids`
    resolved from SQL Server and fails closed (returns []) if empty.
  - Enforces strict vector dimension validation matching the index profile.
  - Uses sqlite-vec (`vec0`) when the `sqlite_vec` extension is installed in the Python runtime,
    and reports `sqlite_vec_loaded` honestly (never claims BLOB fallback is sqlite-vec).
"""

from __future__ import annotations

import math
import sqlite3
import struct
from abc import ABC, abstractmethod
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from providers import DEFAULT_CHUNKING_PROFILE, DEFAULT_EMBEDDING_DIMENSIONS, DEFAULT_EMBEDDING_MODEL, EmbeddingDimensionError


@dataclass(frozen=True)
class VectorChunkRecord:
    project_id: int
    document_id: int
    version_id: int
    chunk_id: int
    chunk_index: int
    access_scope: str
    source_sha256: str
    content: str
    embedding: list[float]
    model_name: str = DEFAULT_EMBEDDING_MODEL
    model_version: str = "local-latest"
    chunking_profile: str = DEFAULT_CHUNKING_PROFILE


class VectorStore(ABC):
    @abstractmethod
    def upsert_chunks(self, records: list[VectorChunkRecord]) -> int:
        ...

    @abstractmethod
    def search_authorized(
        self,
        project_id: int,
        query_embedding: list[float],
        allowed_document_ids: list[int],
        top_k: int = 6,
    ) -> list[dict[str, Any]]:
        ...

    @abstractmethod
    def delete_by_document(self, project_id: int, document_id: int) -> int:
        ...

    @abstractmethod
    def reconcile_with_authorized_ids(self, project_id: int, valid_document_ids: set[int]) -> int:
        ...

    @abstractmethod
    def get_stats(self) -> dict[str, Any]:
        ...


def _pack_f32(values: list[float]) -> bytes:
    return struct.pack(f"<{len(values)}f", *values)


def _unpack_f32(blob: bytes, dimensions: int) -> tuple[float, ...]:
    return struct.unpack(f"<{dimensions}f", blob)


def _cosine_similarity(a: list[float] | tuple[float, ...], b: list[float] | tuple[float, ...]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na == 0.0 or nb == 0.0:
        return 0.0
    return dot / (na * nb)


class SqliteVecVectorStore(VectorStore):
    """Separate SQLite vector store backed by sqlite-vec (`vec0`) when extension is installed."""

    def __init__(
        self,
        db_path: str | Path,
        dimensions: int = DEFAULT_EMBEDDING_DIMENSIONS,
        model_name: str = DEFAULT_EMBEDDING_MODEL,
        require_sqlite_vec: bool = False,
    ) -> None:
        if dimensions <= 0:
            raise ValueError("Vector dimensions must be positive.")
        self._db_path = Path(db_path)
        self._db_path.parent.mkdir(parents=True, exist_ok=True)
        self._dimensions = dimensions
        self._model_name = model_name
        self._sqlite_vec_loaded = False
        self._conn = sqlite3.connect(str(self._db_path), check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._try_load_sqlite_vec(require_sqlite_vec)
        self._init_schema()

    def _try_load_sqlite_vec(self, required: bool) -> None:
        try:
            import sqlite_vec  # type: ignore[import-not-found]

            self._conn.enable_load_extension(True)
            sqlite_vec.load(self._conn)
            self._conn.enable_load_extension(False)
            self._sqlite_vec_loaded = True
        except Exception as exc:
            if required:
                raise RuntimeError(
                    f"sqlite-vec extension is required but unavailable: {exc}"
                ) from exc
            self._sqlite_vec_loaded = False

    def _init_schema(self) -> None:
        with self._conn:
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS index_metadata (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                )
                """
            )
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS vector_chunks (
                    chunk_id INTEGER PRIMARY KEY,
                    project_id INTEGER NOT NULL,
                    document_id INTEGER NOT NULL,
                    version_id INTEGER NOT NULL,
                    chunk_index INTEGER NOT NULL,
                    access_scope TEXT NOT NULL,
                    source_sha256 TEXT NOT NULL,
                    model_name TEXT NOT NULL,
                    model_version TEXT NOT NULL,
                    dimensions INTEGER NOT NULL,
                    chunking_profile TEXT NOT NULL,
                    content TEXT NOT NULL,
                    embedding_blob BLOB NOT NULL
                )
                """
            )
            self._conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_vc_proj_doc ON vector_chunks (project_id, document_id)"
            )
            if self._sqlite_vec_loaded:
                self._conn.execute(
                    f"""
                    CREATE VIRTUAL TABLE IF NOT EXISTS vec_chunks_index USING vec0(
                        chunk_id INTEGER PRIMARY KEY,
                        embedding float[{self._dimensions}]
                    )
                    """
                )
            self._conn.execute(
                "INSERT OR REPLACE INTO index_metadata (key, value) VALUES ('dimensions', ?)",
                (str(self._dimensions),),
            )
            self._conn.execute(
                "INSERT OR REPLACE INTO index_metadata (key, value) VALUES ('model_name', ?)",
                (self._model_name,),
            )
            self._conn.execute(
                "INSERT OR REPLACE INTO index_metadata (key, value) VALUES ('engine', ?)",
                ("sqlite-vec" if self._sqlite_vec_loaded else "sqlite-test-fallback",),
            )

    @property
    def sqlite_vec_loaded(self) -> bool:
        return self._sqlite_vec_loaded

    @property
    def dimensions(self) -> int:
        return self._dimensions

    def _validate_dimensions(self, embedding: list[float]) -> None:
        if len(embedding) != self._dimensions:
            raise EmbeddingDimensionError(
                f"Vector dimension mismatch: store expects {self._dimensions}, got {len(embedding)}."
            )

    def upsert_chunks(self, records: list[VectorChunkRecord]) -> int:
        for rec in records:
            self._validate_dimensions(rec.embedding)
        with self._conn:
            for rec in records:
                blob = _pack_f32(rec.embedding)
                self._conn.execute(
                    """
                    INSERT OR REPLACE INTO vector_chunks (
                        chunk_id, project_id, document_id, version_id, chunk_index,
                        access_scope, source_sha256, model_name, model_version,
                        dimensions, chunking_profile, content, embedding_blob
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        rec.chunk_id,
                        rec.project_id,
                        rec.document_id,
                        rec.version_id,
                        rec.chunk_index,
                        rec.access_scope,
                        rec.source_sha256,
                        rec.model_name,
                        rec.model_version,
                        self._dimensions,
                        rec.chunking_profile,
                        rec.content,
                        blob,
                    ),
                )
                if self._sqlite_vec_loaded:
                    self._conn.execute(
                        "DELETE FROM vec_chunks_index WHERE chunk_id = ?",
                        (rec.chunk_id,),
                    )
                    self._conn.execute(
                        "INSERT INTO vec_chunks_index (chunk_id, embedding) VALUES (?, ?)",
                        (rec.chunk_id, blob),
                    )
        return len(records)

    def search_authorized(
        self,
        project_id: int,
        query_embedding: list[float],
        allowed_document_ids: list[int],
        top_k: int = 6,
    ) -> list[dict[str, Any]]:
        self._validate_dimensions(query_embedding)
        if not allowed_document_ids:
            return []  # Fail closed when caller has no authorized documents

        safe_ids = [int(d) for d in allowed_document_ids]
        placeholders = ",".join("?" for _ in safe_ids)
        rows = self._conn.execute(
            f"""
            SELECT chunk_id, project_id, document_id, version_id, chunk_index,
                   access_scope, source_sha256, model_name, dimensions,
                   chunking_profile, content, embedding_blob
            FROM vector_chunks
            WHERE project_id = ? AND document_id IN ({placeholders})
            """,
            [int(project_id), *safe_ids],
        ).fetchall()

        scored: list[dict[str, Any]] = []
        for row in rows:
            vec = _unpack_f32(row["embedding_blob"], self._dimensions)
            score = _cosine_similarity(query_embedding, vec)
            scored.append(
                {
                    "chunkId": row["chunk_id"],
                    "projectId": row["project_id"],
                    "documentId": row["document_id"],
                    "versionId": row["version_id"],
                    "chunkIndex": row["chunk_index"],
                    "accessScope": row["access_scope"],
                    "sourceSha256": row["source_sha256"],
                    "modelName": row["model_name"],
                    "dimensions": row["dimensions"],
                    "chunkingProfile": row["chunking_profile"],
                    "content": row["content"],
                    "similarityScore": round(max(0.0, min(1.0, score)), 4),
                }
            )
        scored.sort(key=lambda item: item["similarityScore"], reverse=True)
        return scored[: max(1, top_k)]

    def delete_by_document(self, project_id: int, document_id: int) -> int:
        with self._conn:
            chunk_ids = [
                r["chunk_id"]
                for r in self._conn.execute(
                    "SELECT chunk_id FROM vector_chunks WHERE project_id = ? AND document_id = ?",
                    (int(project_id), int(document_id)),
                ).fetchall()
            ]
            if not chunk_ids:
                return 0
            if self._sqlite_vec_loaded:
                placeholders = ",".join("?" for _ in chunk_ids)
                self._conn.execute(
                    f"DELETE FROM vec_chunks_index WHERE chunk_id IN ({placeholders})",
                    chunk_ids,
                )
            cur = self._conn.execute(
                "DELETE FROM vector_chunks WHERE project_id = ? AND document_id = ?",
                (int(project_id), int(document_id)),
            )
            return cur.rowcount

    def reconcile_with_authorized_ids(self, project_id: int, valid_document_ids: set[int]) -> int:
        """Delete orphaned vector records whose SQL Server document_id no longer exists."""
        existing = {
            r["document_id"]
            for r in self._conn.execute(
                "SELECT DISTINCT document_id FROM vector_chunks WHERE project_id = ?",
                (int(project_id),),
            ).fetchall()
        }
        orphans = existing - set(valid_document_ids)
        removed = 0
        for doc_id in orphans:
            removed += self.delete_by_document(project_id, doc_id)
        return removed

    def get_stats(self) -> dict[str, Any]:
        count = self._conn.execute("SELECT COUNT(*) FROM vector_chunks").fetchone()[0]
        return {
            "store_type": "sqlite-vec" if self._sqlite_vec_loaded else "sqlite-test-fallback",
            "sqlite_vec_loaded": self._sqlite_vec_loaded,
            "db_path": str(self._db_path),
            "dimensions": self._dimensions,
            "model_name": self._model_name,
            "chunk_count": int(count),
        }

    def close(self) -> None:
        self._conn.close()
