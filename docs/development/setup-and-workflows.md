# Development setup and workflows

## Repository baseline

The repository currently contains a minimal root `README.md` and this documentation set. It has no application source, dependency manifests, SDK pin, build/test scripts, database setup or CI check to run. Therefore, do not claim a code environment is ready or invent setup commands. The first implementation task must approve and add the stack/toolchain, repository scripts, local configuration pattern and SQL Server test strategy.

## Setup checklist (once implementation stack is approved)

1. Install the exact approved .NET Core/.NET SDK, React/Node package manager and Python runtime used by the implementation; record pinned versions in repository-native manifests.
2. Clone and create a feature branch from the selected base; never commit directly to a protected branch.
3. Configure local-only secrets through the approved secret mechanism; use placeholders in example files and never commit credentials.
4. Provision only approved local/test dependencies and an isolated SQL Server test database. Do not connect test tooling to production data.
5. Restore dependencies using committed lockfiles where supported; run repository-provided format, lint, test and build commands.
6. Document commands and expected results in the applicable service README after the first executable scaffold exists.

Exact commands, ports, service topology and environment variable names remain open until the stack is approved.

## Branching and change hygiene

- Use a focused feature branch and small cohesive commits; branch naming should follow repository/organization policy once defined.
- Inspect `git status` before edits and before commits. Preserve unrelated work and never discard user changes.
- Keep product requirements in `docs/product/`, architecture contracts in `docs/architecture/`, security in `docs/security/`, and delivery sequence in `docs/implementation/`.
- Update module ownership and API/event contracts when implementation boundaries change.
- Do not commit generated secrets, real user/project documents, model prompts containing protected data, or production logs.

## Agent workflow: plan -> implement -> test -> document -> handoff

### Plan

Read `AGENTS.md`, the relevant product/architecture/security docs and current worktree changes. Identify owning module, exact acceptance criteria, dependencies and applicable commands. Call out unresolved decisions; ask the user/product owner rather than inventing credentials, business rules, identities, retention or integrations.

### Implement

Make the smallest end-to-end vertical slice. Follow the module boundary and API contract; separate DTOs from persistence. Enforce authorization in service/API boundaries, not only the client. Keep AI output attributed, cited and reviewable. Do not add speculative infrastructure.

### Test

Run the narrowest applicable tests first, then related integration/security checks. Test both authorized and denied paths. For RAG, assert forbidden data is blocked before retrieval/LLM invocation. Report exact commands and unavailable dependencies; do not replace failed integration evidence with a passing mock.

### Document

Update canonical contracts and behavior docs, setup commands, tests and links. Keep one source of truth for each requirement. Mark unapproved decisions as proposals/open questions.

### Handoff

Report summary, files/modules changed, checks and outcomes, known limitations, approval gates, and next dependency. Confirm the change does not claim unsupported behavior. For a release, include migration/configuration and operational impact.

## Stop conditions and ask-for-input rules

Stop before production-impacting work if any of the following is unresolved:

- Identity provider, credentials, service-account permissions, mailbox consent or tenant/folder access.
- Meaning of “ABAP” in the requested RBAC/ABAP/ABAC distinction.
- Authorization precedence, organization/department hierarchy, administrator data access or membership source of truth.
- Business definitions for project health, overdue, near contract expiry, weakest contractor, risk thresholds or action transitions.
- Document/email/voice retention, deletion, legal hold, data residency, encryption keys or audit retention.
- LLM/embedding/vector/speech provider, model-data handling or autonomous side effects.
- API compatibility, deployment topology, recovery targets or production-scale acceptance conditions.

Use fake identities, synthetic data and mocked providers only for isolated tests; label them as test fixtures.

## Current validation for docs-only repository

No repository-defined formatter, test runner or build exists. For docs-only changes, validate Markdown links and references, inspect `git diff --check`, review the diff/status, and ensure the requested docs exist. Once code tooling is introduced, add reproducible scripts and update this section rather than relying on undocumented local commands.
