# GitHub Copilot instructions

- Treat [`docs/product/vision-and-scope.md`](../docs/product/vision-and-scope.md) as the product scope and [`docs/architecture/solution-architecture.md`](../docs/architecture/solution-architecture.md) as the proposed technical boundary. The primary specification is reflected in the docs index.
- Before coding, inspect the repository and current changes. This repository may still be documentation-only; do not assume application code, a framework, or build commands exist.
- Follow **plan -> implement -> test -> document -> handoff**. Make a bounded change, run the smallest relevant checks, update canonical docs, and report exact validation and unresolved blockers.
- Preserve the named subsystems, entities, ADRs, phases, and NFR targets. Follow module ownership, API contracts, DTO/event names, and vertical slices in the architecture and backlog docs.
- Enforce **Authorization First, Retrieval Second, LLM Third**. Filter authorization before retrieval; never expose protected content, metadata, or citations to retrieval or a model.
- Do not invent business facts, identity-provider behavior, credentials, tenant configuration, retention rules, or production infrastructure. Stop for input when these are required; use clearly identified test fixtures only in tests.
- Keep current-phase scope and exclusions intact. Label unapproved implementation choices as proposals, and update related Markdown docs when approved behavior changes.
- Preserve unrelated work. Verify changed files, internal links, and applicable tests before handoff.
