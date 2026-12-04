# Project 360 Main-Branch Conformance Review — 2026-12-04

## 1. Review metadata

| Item | Value |
|---|---|
| Repository | `alitahmasb/IT-Project-Intelligence-Copilot` |
| Reviewed branch | `main` |
| Reviewed HEAD | `6e009a30d6f5934b8db9b651db0b9524c44dad18` |
| Previous comparison baseline | `7129cb8809d13c032ee4e33a71afc2ea970df09d` |
| New commits in comparison | `fc66a6ebce195aa4902fdea54f1edddda12ef09a`, `6e009a30d6f5934b8db9b651db0b9524c44dad18` |
| Review type | Read-only source and architecture inspection |
| Runtime validation | Not performed; no build, automated test suite, or integration test was executed |

This review records the architecture and implementation gaps observed after the latest Project 360 changes. It supplements, and does not silently replace, `docs/reviews/2026-11-24-implementation-conformance-audit.md`.

## 2. Executive assessment

**Overall status: NOT READY for production or ingestion of real bank data.**

The latest changes add useful product capabilities, notably hybrid Persian OCR integration, local-folder registration and project mapping workflows, Persian/English locale support, and additional authorization/audit handling. These are meaningful product increments, but they do not close the core architecture gaps recorded in ADR-011 and ADR-012.

The most material unresolved issues are:

1. PostgreSQL/pgvector is still used for business persistence and embeddings, contrary to ADR-011.
2. The application remains directly coupled to Gemini, rather than using Ollama as the local default through a provider abstraction, contrary to ADR-012.
3. Express remains the active application backend while a separate .NET API skeleton and FastAPI service coexist; the authoritative runtime boundary is not established.
4. The Python service's internal token check is fail-open when `PYTHON_SERVICE_TOKEN` is absent.
5. The folder workflow records browser-selected directory metadata; it is not an operating-system-level folder scanner or a complete document-ingestion pipeline.
6. The OCR profile endpoint is invoked through a Python subprocess from Express, while FastAPI exposes a separate HTTP service contract. This is a second, competing Python invocation path.
7. The .NET project still targets .NET 8 and references Npgsql/Pgvector packages.

The latest UI and workflow improvements must not be interpreted as completion of the persistence, AI runtime, or backend-boundary architecture.

## 3. Positive changes observed on main

The following changes are present in the reviewed source. Their presence does not imply end-to-end acceptance testing.

### 3.1 Hybrid Persian OCR

- `src/ai/ocr/pdf_ocr_hybrid.py` is integrated and identifies itself as OCR profile version `5.4.0`.
- The implementation exposes a profile function and PDF extraction/report functions.
- `src/ai/app.py` exposes profile and extraction endpoints under `/api/v1/tools/ocr/*`.
- The OCR profile is surfaced in the administrative folder UI.

**Acceptance status:** source integration observed; representative Persian PDF accuracy, throughput, failure handling, and end-to-end ingestion have not been verified in this review.

### 3.2 Local folder registration and project mapping

- `AdminFoldersView.tsx` supports root registration, browser directory selection, manual subfolder entry, mapping to an existing project, and proposing a project for approval.
- `server.ts` adds per-user folder-root and mapping endpoints.
- Project proposals created from folders are marked `PendingApproval`.
- Audit events are recorded for folder registration, scanning, mapping, unmapping, and project proposal operations.

**Acceptance status:** initial workflow implementation observed; real local filesystem scanning, file-content ingestion, and continuous synchronization are not established.

### 3.3 Localization and UI

- `src/i18n/LocaleContext.tsx` provides a centralized locale context.
- Persian/English selection and RTL/LTR behavior have been introduced in the UI.

**Acceptance status:** implementation is present; full localization coverage and accessibility/visual regression testing were not performed.

### 3.4 Authorization and audit improvements

- Additional capability checks and folder/project ownership scoping are present.
- User profile update logic and role handling have changed since the previous audit.

**Acceptance status:** improvements are visible in source, but the complete RBAC/ABAC matrix, negative authorization tests, and audit-failure behavior still require verification. Findings from the previous audit that may have been partially addressed must be re-tested rather than assumed fixed.

## 4. Current conformance findings

### P0 — Architecture blockers

#### ARC-011-01 — PostgreSQL/pgvector remains the persistence implementation

**Evidence**
- `src/db/schema.ts` imports `pgTable` and `vector` from `drizzle-orm/pg-core`.
- `src/db/index.ts` uses `drizzle-orm/node-postgres` and `pg.Pool`.
- `src/db/schema.ts` stores a 768-dimensional embedding using `vector('embedding', ...)`.
- `src/dotnet-api/ProjectIntelligence.Api.csproj` references `Npgsql.EntityFrameworkCore.PostgreSQL` and `Pgvector.EntityFrameworkCore`.

**Decision violated:** ADR-011 requires SQL Server as the authoritative relational system of record and a physically separate vector store. The local PoC vector store is a separate SQLite database using sqlite-vec; the existing BLOB-based prototype is not proof of sqlite-vec integration.

**Required correction**
1. Move business entities, identities, memberships, ACL metadata, document metadata/versioning, approvals, jobs, and audit records to SQL Server.
2. Remove pgvector from the business persistence schema.
3. Implement a separate vector-store interface and SQLite+sqlite-vec local adapter.
4. Keep stable SQL Server identifiers and lineage references in vector records.
5. Add cross-store indexing/reconciliation, deletion, reprocessing, and access-revocation tests.

**Exit criteria:** no PostgreSQL/Npgsql/pgvector dependency remains on the authoritative application path; SQL Server integration tests and separate SQLite+sqlite-vec tests pass.

#### ARC-012-01 — Gemini remains a required/direct AI provider path

**Evidence**
- `src/server/gemini.ts` constructs a Google GenAI client using `GEMINI_API_KEY`.
- Embeddings use `gemini-embedding-2` with a hard-coded 768-dimensional output.
- Grounded generation directly invokes `gemini-4-hydrogen`.

**Decision violated:** ADR-012 requires a local-first runtime, with Ollama as the default provider for the current PoC and hosted providers only as optional adapters after explicit approval. The approved local embedding profile is `qwen3-embedding:0.6b` with 1024 dimensions; the local generation default is `qwen3.5:4b`.

**Required correction**
1. Introduce explicit generation and embedding provider interfaces.
2. Implement and configure Ollama as the default local provider.
3. Make hosted providers opt-in and non-required for the local PoC.
4. Store model name, version, dimension, normalization, and chunking profile as index metadata.
5. Add tests proving the application works with no Gemini key and that incompatible embedding dimensions are rejected.

**Exit criteria:** core demo/RAG workflows run offline with Ollama and do not require Gemini credentials.

### P1 — Runtime and integration-boundary blockers

#### ARC-012-02 — No single authoritative backend runtime

**Evidence**
- Root `server.ts` remains a large Express application and owns business routes and persistence calls.
- `src/dotnet-api/` contains a separate .NET API project.
- `backend/server.ts` is another server entry point.
- `src/ai/app.py` exposes a FastAPI service.

**Decision violated:** ADR-012 defines .NET as the authoritative application/API boundary and Python as the private AI/document-processing boundary. The current repository contains overlapping backend runtimes without a demonstrated migration boundary.

**Required correction**
1. Declare .NET as the authoritative API for the target architecture.
2. Move business workflows, identity, authorization, and transactions behind .NET.
3. Keep Python focused on OCR, parsing, chunking, embedding, retrieval, and model orchestration.
4. Explicitly isolate any temporary Express/Bun preview runtime and prevent it from becoming a second production API.
5. Document migration sequencing and endpoint ownership.

**Exit criteria:** one documented and tested authoritative API path exists; duplicate business routes are removed or explicitly isolated.

#### ARC-012-03 — Competing Python invocation paths

**Evidence**
- `src/ai/app.py` exposes FastAPI endpoints with a versioned HTTP path.
- `server.ts` invokes Python directly through `execFileAsync('python3', ...)` for the OCR profile endpoint.
- The Express route imports the OCR module in a subprocess rather than calling the private FastAPI service.

**Decision violated:** ADR-012 requires one versioned private Python service contract and explicitly rejects undocumented mixtures of subprocess and HTTP invocation paths.

**Required correction**
1. Select the private HTTP service contract as the supported target path.
2. Route .NET-to-Python calls through that contract.
3. Remove direct Python subprocess execution from application request handlers, except for a separately approved operational utility.
4. Make interpreter/service URL configuration explicit; do not hard-code `python3`.
5. Add contract, timeout, cancellation, retry, and health/readiness tests.

**Exit criteria:** a single documented invocation path is used by the authoritative backend.

#### SEC-012-01 — Python internal service authentication is fail-open when token is unset

**Evidence**
- In `src/ai/app.py`, `require_internal_service_token` returns successfully when `PYTHON_SERVICE_TOKEN` is empty.
- As a result, protected endpoints do not require a token unless deployment configuration happens to set one.

**Risk:** a misconfigured deployment can expose internal document-processing endpoints without service authentication.

**Required correction**
1. Fail startup or reject protected requests when the token/approved service authentication configuration is absent.
2. Keep the service private and non-browser-accessible at the network layer.
3. Prefer a managed service identity or rotated secret mechanism for deployment; never log the secret.
4. Add tests for missing, invalid, and valid credentials.

**Exit criteria:** missing credentials deny access by default; deployment readiness fails if required service authentication is not configured.

#### FOLD-360-01 — Browser directory selection is not a real local filesystem scanner

**Evidence**
- `AdminFoldersView.tsx` uses the browser's `webkitdirectory` file input.
- The browser provides selected file metadata and `webkitRelativePath`; the UI submits discovered folder names and counts.
- `server.ts` registers those submitted folder names/counts as mappings and constructs a path from the configured root plus folder name.

**Risk:** the workflow may be described as scanning local folders even though it does not demonstrate a trusted OS-level scanner, recursive change detection, content reading, hashing, or ingestion. Browser-selected file metadata is not equivalent to unrestricted access to the configured root path.

**Required correction**
1. Name the current feature accurately as browser-assisted folder discovery/registration.
2. If full scanning is required, define a signed/managed local agent or another approved OS-level mechanism.
3. Specify allowed roots, symlink/reparse-point handling, path canonicalization, file-size/type limits, incremental scan state, hashing, and user consent.
4. Connect discovered files to a job-based ingestion pipeline with quarantine and audit states.
5. Do not trust client-supplied file counts or paths as authoritative evidence of filesystem contents.

**Exit criteria:** documented scanner architecture and security model exist; integration tests prove actual filesystem discovery and controlled ingestion. Until then, UI/product claims must remain limited to browser-assisted discovery.

#### OCR-360-01 — OCR profile visibility is not proof of OCR ingestion integration

**Evidence**
- The UI requests `/api/v1/ocr/profile`.
- The Express handler obtains the profile by executing Python directly.
- FastAPI separately exposes `/api/v1/tools/ocr/profile` and `/api/v1/tools/ocr/extract`.

**Risk:** a visible OCR engine profile can be mistaken for an end-to-end document ingestion capability. The inspected flow does not establish that uploaded/discovered documents are queued, extracted, versioned, indexed, access-filtered, and made searchable through the approved architecture.

**Required correction**
1. Route OCR through the single private Python service contract.
2. Implement asynchronous ingestion jobs and explicit states (queued, processing, succeeded, failed, needs-review).
3. Persist document/version/job metadata in SQL Server and extracted chunks/embeddings in the separate vector store.
4. Add representative Persian scanned/native PDF fixtures and measurable extraction-quality acceptance thresholds.
5. Verify ACL enforcement before extracted content reaches retrieval or an LLM.

**Exit criteria:** an end-to-end test proves document discovery/upload → OCR → review → indexing → authorized retrieval with citations.

### P2 — Framework and quality risks

#### DOTNET-360-01 — .NET project target and persistence packages are not aligned with the agreed target

**Evidence**
- `src/dotnet-api/ProjectIntelligence.Api.csproj` targets `net8.0`.
- It references Npgsql and Pgvector packages.

**Required correction**
- Confirm and adopt the currently approved .NET target framework for the project.
- Replace PostgreSQL-specific dependencies as part of the SQL Server migration.
- Add CI build and integration tests against the selected SQL Server version.

**Exit criteria:** the .NET API builds under the approved target framework and uses the approved SQL Server persistence implementation.

#### QA-360-01 — New capabilities lack demonstrated acceptance evidence

**Evidence**
- This review inspected source files and repository metadata only.
- No build, unit-test, integration-test, OCR benchmark, or end-to-end execution was performed as part of this review.

**Required correction**
- Add automated tests for folder ownership/isolation, project approval, role/capability enforcement, audit failures, OCR extraction, Python service authentication, provider selection, SQL Server persistence, and vector-store consistency.
- Add CI checks for frontend build, .NET build, Python tests/lint, and integration tests using synthetic data.
- Publish test artifacts and benchmark fixtures.

**Exit criteria:** required CI checks pass and acceptance evidence is linked from the relevant feature documentation.

## 5. Previous audit findings that require revalidation

The 2026-11-24 audit included findings about user role defaults/self-service role changes, incomplete Persian RTL support, and authorization policy gaps. The latest changes appear to address parts of the role/profile and locale work. This review does **not** mark those earlier findings as fully resolved because the complete end-to-end authorization matrix, negative tests, audit failure behavior, and full localization coverage were not verified.

The previous audit remains historical evidence for its own reviewed snapshot. Use this review for the 2026-12-03 main snapshot and update finding statuses only after tests demonstrate closure.

## 6. Recommended remediation order

| Order | Work package | Dependencies | Required deliverable |
|---|---|---|---|
| 1 | Confirm authoritative backend and persistence target | Project-owner architecture approval | Updated solution architecture and migration plan |
| 2 | SQL Server system-of-record migration | 1 | SQL Server repositories, migrations, integration tests |
| 3 | Separate vector-store adapter | 1, 2 | SQLite+sqlite-vec PoC, lineage and reconciliation tests |
| 4 | Local-first AI provider abstraction | ADR-012 | Ollama generation/embedding adapters; no-key offline test |
| 5 | Consolidate .NET-to-Python service boundary | 1, 4 | Private versioned HTTP contract and service-auth tests |
| 6 | Secure and complete folder discovery/ingestion | 2, 3, 5 | Approved scanner model and end-to-end ingestion tests |
| 7 | OCR quality and workflow acceptance | 5, 6 | Persian PDF corpus, quality report, review queue, retrieval test |
| 8 | CI and regression gate | Across all work packages | Reproducible build/test evidence |

Do not expand the feature surface until the P0 architecture decisions are reflected in the executable application path.

## 7. Data-handling and release gate

Until P0 and security-critical P1 findings are closed and independently tested:

- Use synthetic or explicitly approved non-sensitive test data only.
- Do not connect the prototype to real bank mailboxes, document shares, contracts, or production databases.
- Do not interpret UI presence, endpoint presence, or a successful health response as proof of end-to-end readiness.
- Require explicit review of authorization, audit, retention, encryption, secrets, and deployment configuration before any bank-data pilot.

## 8. Review limitations

This is a source-level conformance review, not a penetration test, code execution report, or production-readiness certification. Findings are based on the referenced `main` snapshot and the inspected files. Line numbers are intentionally omitted because they can change; use the named symbols and paths as evidence anchors.

## 9. Related architecture records

- `docs/architecture/ADR-011-persistence-separation.md`
- `docs/architecture/ADR-012-local-ai-runtime.md`
- `docs/reviews/2026-11-24-implementation-conformance-audit.md`

---
**Review conclusion:** the latest Project 360 changes improve visible product capabilities, but the repository remains architecturally non-conformant in persistence, AI runtime, and backend service boundaries. The next development cycle should prioritize these foundations and prove closure with automated acceptance tests.
