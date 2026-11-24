# .NET Core 8 API Gateway & LLM Runtime (ADR-002)

This directory contains the ASP.NET Core 8 backend and LLM Runtime matching
`docs/architecture/solution-architecture.md` and `docs/architecture/api-contract.md`.

## Architecture Alignment

- **Database (ADR-001 / Cloud SQL PostgreSQL + pgvector)**: Connects to the same
  PostgreSQL schema (`src/db/schema.ts`) via `NpgsqlDataSource` and `pgvector`
  using `SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`, and `SQL_PASSWORD`.
- **Authorization First (ADR-009)**: `AuthorizationPolicyEngine` evaluates
  `Personal`, `Project`, `Department`, `Organization`, and `System` scopes before
  any `document_chunks` vector query executes.
- **LLM Runtime & Embeddings (ADR-005)**: `LlmRuntimeService` uses
  `gemini-embedding-2` (`outputDimensionality: 768`) for vector retrieval and
  `gemini-4-hydrogen` for grounded answers with citations.
- **Python LLM Tools (ADR-004)**: Calls `src/ai/app.py` (`PYTHON_TOOLS_URL`) for
  SHA-256 deduplication, semantic chunking, meeting extraction, and contradiction
  detection.

## Running Locally (requires .NET 8 SDK)

```bash
# Terminal 1: Python LLM Tools service
pip install -r src/ai/requirements.txt
uvicorn app:app --app-dir src/ai --port 8001

# Terminal 2: .NET Core 8 API Gateway & LLM Runtime
dotnet run --project src/dotnet-api/ProjectIntelligence.Api.csproj
```

> **AI Studio Preview Note**: Because the AI Studio preview container ships with
> Node.js 22 and Python 3.11 (without the `.NET` SDK), the root `server.ts`
> mirrors this exact `/api/v1/*` contract live in preview while executing the
> real Python 3.11 tools (`src/ai/llm_tools.py`), Cloud SQL PostgreSQL +
> `pgvector`, and server-side Gemini API.
