# Project 360 Main-Branch Conformance Review — 2026-12-04

## 1. Review metadata

| Item | Value |
|---|---|
| Repository | `alitahmasb/IT-Project-Intelligence-Copilot` |
| Reviewed branch | `main` |
| Reviewed HEAD | `6e009a30d6f5934b8db9b651db0b9524c44dad18` |
| Previous comparison baseline | `7129cb8809d13c032ee4e33a71afc2ea970df09d` |
| New commits in comparison | `fc66a6ebce195aa4902fdea54f1edddda12ef09a`, `6e009a30d6f5934b8db9b651db0b9524c44dad18` |
| Review type | Source, architecture, and remediation tracking review |

This review supplements—and does not silently replace—[the 2026-11-24 implementation conformance audit](2026-11-24-implementation-conformance-audit.md).

## 2. Executive assessment

**Overall status: NOT READY for production or ingestion of real bank data until workstation SQL Server, `sqlite-vec`, `.NET`, and live Ollama integration tests pass.**

The Project 360 increments added meaningful capabilities (hybrid Persian OCR `v5.4.0`, per-user folder registration & project mapping, Expert approval queue, bilingual Persian/English RTL/LTR UI, and stricter RBAC/ABAC checks), while leaving core ADR-011 and ADR-012 architecture gaps open on `main`.

## 3. Conformance findings and remediation status (updated 2026-12-04)

| Finding ID | Priority | Original Finding | Remediation Implemented in Workspace | Remaining Exit Criteria (Requires Target Workstation) |
|---|---|---|---|---|
| **DOC-INDEX-01** (PR #9 Codex P2) | P2 | Review document missing from `docs/README.md`. | **Closed**: Added review file and indexed it under `Start here` in [docs/README.md](../README.md). | None. |
| **SEC-012-01** | P1 | Python FastAPI internal token check failed open when `PYTHON_SERVICE_TOKEN` was absent. | **Closed in code & unit tests**: Extracted fail-closed `verify_internal_service_token` in `src/ai/service_auth.py` used by `src/ai/app.py`; returns HTTP `503` when unconfigured, HTTP `401` on missing/invalid `X-Internal-Service-Token`, plus `/ready` failing closed with `503`. | Verify against live FastAPI process behind private network boundary. |
| **ARC-012-01** | P0 | Direct Gemini coupling (`gemini-embedding-2` 768d, `gemini-4-hydrogen`); Ollama not default provider. | **Partially closed (abstractions & local defaults implemented & unit-tested)**: Added `src/ai/providers.py` (`OllamaEmbeddingProvider` 1024d `qwen3-embedding:0.6b`, `OllamaGenerationProvider` `qwen3.5:4b`, strict dimension mismatch rejection), `src/server/aiProvider.ts` (defaulting to Ollama with zero cloud key; Gemini strictly opt-in preview), updated `src/dotnet-api/Services/LlmRuntimeService.cs` and `server.ts`. | Run live end-to-end RAG & embedding tests against local Ollama daemon (`qwen3.5:4b`, `qwen3-embedding:0.6b`). |
| **ARC-011-01** | P0 | PostgreSQL/pgvector used in schema and `.NET` project instead of SQL Server + physically separate SQLite/`sqlite-vec`. | **Partially closed**: Removed `Npgsql.EntityFrameworkCore.PostgreSQL` and `Pgvector.EntityFrameworkCore` from `src/dotnet-api/ProjectIntelligence.Api.csproj` and added `Microsoft.EntityFrameworkCore.SqlServer`. Added separate `SqliteVecVectorStore` (`src/ai/vector_store.py`) supporting `vec0` when `sqlite_vec` is installed, honest `sqlite_vec_loaded` status reporting, strict dimension validation, fail-closed `allowed_document_ids` pre-filter, deletion, and reconciliation (verified by unit tests). | Migrate authoritative business schema & integration tests to live SQL Server; load native `sqlite-vec` extension and pass cross-store reconciliation tests. Note: root `src/db/*` remains the isolated AI Studio cloud preview persistence layer. |
| **ARC-012-02** | P1 | Three overlapping backend runtimes (Express `server.ts`, `.NET` skeleton, Bun `backend/server.ts`). | **Partially closed**: Removed obsolete Bun health-only stub (`backend/server.ts`, `backend/README.md`). Target authoritative API remains `src/dotnet-api/`; root `server.ts` is strictly the isolated AI Studio preview runtime. | Complete `.NET` Core API vertical slice migration and run `dotnet build` / `dotnet test`. |
| **ARC-012-03** | P1 | Competing raw `execFileAsync('python3', ...)` subprocess call in `server.ts` alongside FastAPI contract. | **Closed**: Removed `execFileAsync` from `server.ts`; unified all Python tool & OCR profile calls through `src/server/pythonTools.ts` prioritizing `PYTHON_SERVICE_URL` + fail-closed `X-Internal-Service-Token`, with configurable `PYTHON_EXECUTABLE` preview fallback. | Verify private HTTP integration between `.NET` API and FastAPI service. |
| **FOLD-360-01** | P1 | Browser directory picker phrasing could be mistaken for an OS-level background folder scanner / ingestion worker. | **Closed in UI/docs**: Accurately renamed UI strings in `src/i18n/LocaleContext.tsx` to **Browser-Assisted Folder Discovery** (explicitly stating metadata-only discovery, no OS background watcher, no file-content upload). | Implement workstation/OS folder sync worker separately if scheduled local filesystem ingestion is required. |
| **OCR-360-01** | P1 | OCR integration lacked async ingestion job states and corpus verification. | **Partially closed**: Added explicit async OCR job states (`queued \| processing \| succeeded \| failed \| needs_review`) in `src/ai/app.py`, fixed regex escapes in `src/ai/ocr/pdf_ocr_hybrid.py`, and unit-tested signature selection & raw-file SHA-256. | Benchmark `pdf_ocr_hybrid.py` on representative Persian scanned/mixed PDFs with PyMuPDF + Tesseract installed on Windows workstation. |
| **QA-360-01** | P2 | Automated conformance test suite not executed. | **Partially closed**: Added and executed Python stdlib conformance tests (`tests/test_conformance.py`) and TypeScript policy/provider tests (`tests/policy.test.ts`), plus `py_compile`, `tsc --noEmit`, and `vite build`. | Execute `.NET`, SQL Server, `sqlite-vec`, Ollama, and Tesseract integration tests on target environment. |
