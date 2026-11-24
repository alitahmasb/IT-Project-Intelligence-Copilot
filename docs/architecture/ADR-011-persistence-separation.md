# ADR-011: Separate SQL Server System of Record from Vector Persistence

- **Status:** Accepted direction; implementation pending
- **Date:** 2026-11-24
- **Decision owner:** Project owner
- **Supersedes:** Any prototype implementation that colocates relational business data and embeddings in PostgreSQL/pgvector
- **Related:** ADR-001, ADR-005, ADR-009, ADR-010

## Context

The product requires a durable, auditable relational system of record and a separate embedding/vector retrieval capability. The current prototype uses PostgreSQL for all business entities and pgvector for embeddings in the same database. This conflicts with the SQL Server primary-database requirement and the project owner's explicit requirement to separate relational and vector persistence.

The project already has a local SQLite/Ollama RAG proof of concept. Its current vector implementation stores float arrays as BLOBs and scans them in Python; it is not yet a sqlite-vec implementation.

## Decision

1. **SQL Server is the authoritative relational database.** It owns business entities, relationships, identities, memberships, role assignments, document metadata/version records, ACL metadata, processing states, source references, audit events, approvals, reports and job metadata.
2. **Embeddings and vector retrieval are physically separate from SQL Server.** They must not be stored in the same relational database/schema as business records.
3. **Local PoC implementation:** use a separate SQLite database with the SQLite vector extension `sqlite-vec`. Existing BLOB-based `local_pdf_rag.py` is a migration/reference asset, not proof that sqlite-vec is already installed.
4. **Production vector engine remains open** until measured against the SPS target of 100,000,000+ chunks, authorization-filtered retrieval, operational resilience, backup/restore and lifecycle requirements.
5. Python AI services own extraction, chunking, embedding generation and vector-store operations behind explicit interfaces. The .NET API owns identity, authorization and business transactions.
6. Every vector record must reference stable SQL Server identifiers for project, document, document version and chunk lineage. Vector records are derived/rebuildable data, not authoritative business records.
7. Embedding model name, version, dimension, normalization and chunking profile must be explicit index metadata. Do not hardcode one model's dimension into the business schema.
8. Deletion, reprocessing, version replacement and access revocation must propagate to the vector index. The SQL Server source remains authoritative if the stores become inconsistent.

## Security contract

- Authorization is resolved from SQL Server before candidate text is returned from vector search or sent to an LLM.
- Vector metadata may accelerate filtering but is not the source of truth for access decisions.
- Returned document/version/chunk IDs are revalidated against SQL Server before generation and before citation delivery.
- Policy evaluation or source revalidation failure must fail closed.
- A shared source hash must not merge document ownership or widen access across projects/scopes.

## Consequences

### Positive
- SQL Server remains the bank-aligned system of record.
- Vector workloads can be tuned, rebuilt, backed up and scaled independently.
- Local development can operate offline with Ollama and SQLite.
- Model changes do not require changing relational business schemas.

### Trade-offs and risks
- Cross-store consistency is not an ACID transaction. Use an indexing job/outbox pattern, idempotent upserts, explicit index states and reconciliation.
- SQLite+sqlite-vec is a local/single-node PoC choice; the SPS production scale target is not proven by this choice.
- Authorization filters and revocation propagation require explicit design and security tests.
- Reindexing must be versioned and observable.

## Required implementation work

- Replace PostgreSQL/Drizzle/Npgsql business persistence with SQL Server persistence.
- Remove pgvector from the business database.
- Define a `IVectorStore`/Python equivalent contract with upsert, search, delete, health and rebuild operations.
- Implement the local SQLite+sqlite-vec adapter and integration tests.
- Add SQL Server document/chunk metadata and indexing job records.
- Add consistency reconciliation and revocation tests.
