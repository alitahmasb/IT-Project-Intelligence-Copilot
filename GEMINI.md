# Gemini agent instructions

## Product and scope

Implement the **Enterprise IT Project Intelligence Copilot** as a project Digital Brain and decision-support platform. The product requirements and current-phase boundaries are in [`docs/product/vision-and-scope.md`](docs/product/vision-and-scope.md); the canonical documentation index is [`docs/README.md`](docs/README.md). Preserve all specified subsystems, entities, phases, ADRs, and NFR targets. Do not add excluded correspondence, BPM, ERP, finance, or HR systems.

The repository currently has no application code or build/test configuration. Proposed module paths, routes, DTOs, events, and technology details are guidance, not approved infrastructure. Inspect the worktree and existing conventions before implementation.

## Execution protocol

Use **plan -> implement -> test -> document -> handoff**:

1. Inspect scope, worktree status, relevant docs/code, dependencies, and available checks.
2. Implement the smallest coherent change within the owning module; preserve unrelated changes.
3. Run focused tests/checks and report commands/results. For AI and RAG work, validate citations, provenance, and authorization boundaries, not only response quality.
4. Update canonical docs and relative links with behavior changes.
5. Hand off changed files, validation, risks, unresolved decisions, and next dependencies.

## Safety and decision gates

- Enforce **Authorization First, Retrieval Second, LLM Third**. Permission-filter every retrieval candidate before it reaches RAG or an LLM; protect document content, metadata, and citations.
- Do not make up credentials, business rules, project/contract facts, identity configuration, retention requirements, or deployment/provider commitments. Ask for input when these block correct work.
- Keep generated risks, actions, decisions, evaluations, and reports distinguishable from approved human records. Do not perform consequential actions without an explicit approval flow.
- Obtain approval before changing scope, NFRs, ADRs, permission semantics, or public API compatibility. Mark unapproved design details as proposals.
- Keep secrets and sensitive content out of source, fixtures intended for production, and logs. Preserve user changes and report failed or unavailable checks plainly.
