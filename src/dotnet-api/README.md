# .NET Core 8 Authoritative API & AI Orchestrator (ADR-002, ADR-011, ADR-012)

This directory contains the ASP.NET Core 8 authoritative API boundary matching
`docs/architecture/solution-architecture.md`, `docs/architecture/ADR-011-persistence-separation.md`,
and `docs/architecture/ADR-012-local-ai-runtime.md`.

## Architecture Alignment

- **Authoritative System of Record (ADR-011 — SQL Server)**: Uses `Microsoft.EntityFrameworkCore.SqlServer` / `Microsoft.Data.SqlClient` (T-SQL parameterized queries, zero PostgreSQL/Npgsql/pgvector dependencies). Configured via `SQLSERVER_CONNECTION_STRING` or `SQL_HOST` / `SQL_DB_NAME` / `SQL_USER` / `SQL_PASSWORD`.
- **Physically Separate Vector Store (ADR-011)**: Never stores or queries embeddings inside SQL Server. `LlmRuntimeService.SearchAuthorizedVectorsAsync` sends SQL Server-authorized document IDs to the private Python FastAPI service (`/api/v1/tools/vectors/search`) backed by a separate SQLite + `sqlite-vec` database, then revalidates every returned citation.
- **Authorization First (ADR-009 / SEC-004)**: `AuthorizationPolicyEngine` enforces `Personal`, `Project`, `Department`, `Organization`, and `System` scopes before vector retrieval or mutations. `SystemAdmin` does not implicitly gain read access to confidential project documents.
- **Local-First AI Runtime (ADR-012)**: `LlmRuntimeService` defaults to local **Ollama** (`qwen3.5:4b` generation, `qwen3-embedding:0.6b` 1024-dimensional embeddings) with strict dimension validation and zero required cloud API keys.
- **Private Versioned Python Service Contract (ADR-004 / ARC-012-03 / SEC-012-01)**: Communicates with `src/ai/app.py` exclusively over HTTP (`/api/v1/tools/*`) with mandatory fail-closed `X-Internal-Service-Token`.

## Running Locally (requires .NET 8 SDK + SQL Server + Ollama)

```bash
# Terminal 1: Private Python AI, Hybrid OCR & separate SQLite+sqlite-vec vector service
# Copy .env.example to .env (sets REQUIRE_SQLITE_VEC=true by default) or export directly:
export PYTHON_SERVICE_TOKEN="replace-with-strong-secret"
export REQUIRE_SQLITE_VEC="true"
pip install -r src/ai/requirements.txt
uvicorn app:app --app-dir src/ai --env-file .env --host 127.0.0.1 --port 8001

# Terminal 2: Authoritative .NET Core 8 API
export PYTHON_SERVICE_URL="http://127.0.0.1:8001"
export PYTHON_SERVICE_TOKEN="replace-with-strong-secret"
export OLLAMA_BASE_URL="http://127.0.0.1:11434"
dotnet build src/dotnet-api/ProjectIntelligence.Api.csproj
dotnet run --project src/dotnet-api/ProjectIntelligence.Api.csproj
```

> **AI Studio Cloud Preview Isolation Note**: The AI Studio browser preview container provides Node.js 22 and Python 3.11 without `.NET` SDK, SQL Server, or Ollama. Root `server.ts` is strictly an isolated preview adapter for the React UI and is NOT the authoritative production API.
