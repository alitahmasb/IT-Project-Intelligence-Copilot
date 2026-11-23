# Agent execution guide

## Mission and source of truth

Build the **Enterprise IT Project Intelligence Copilot**: an enterprise platform that gives each project an independent Digital Brain, unifying project, document, contract, meeting, action, email, risk, and decision knowledge for evidence-based management. The product specification is the source for product scope and named requirements. Start with the product and architecture documents in [`docs/README.md`](docs/README.md); keep them consistent when approved decisions change.

The repository is documentation-first and currently has no application code, dependency manifests, or configured build/test commands. Proposed paths, API names, DTOs, event names, and technical details in the docs are implementation guidance, not evidence that a runtime or infrastructure has been selected.

## Scope

Current scope: Project Management; Document Intelligence; Contract Management; Meeting Intelligence; Action Management; Outlook-based Email Intelligence; Organization Knowledge; Project Knowledge Graph; RAG Engine; Executive Copilot; Reporting Engine; Presentation Generator; Background AI Engine; Folder Intelligence; Speech Intelligence; Smart Worklist; and dashboards/decision support.

Out of scope for the current phase: organizational correspondence system, enterprise BPM, ERP, financial system, and HR system. Do not silently add these or replace named integrations. Internal projects may have multiple Jira projects, internal teams and budgets, and no contract; outsourced projects may have a contractor, contract, amendments, guarantees, and payments. Treat these as distinct project types, not assumptions that every project has every entity.

## Agent workflow

For each assignment follow **plan -> implement -> test -> document -> handoff**:

1. **Plan:** inspect branch status, relevant files, and existing conventions; trace dependencies; propose a bounded change. Identify unanswered business or security decisions before relying on them.
2. **Implement:** make the smallest coherent change in the assigned scope. Preserve existing user changes. Follow the module ownership and API/event naming in the architecture docs; mark new design choices as proposals until approved.
3. **Test:** run the smallest applicable repository check, then targeted tests. For authorization-sensitive behavior, prove denied users cannot retrieve or infer protected content. Report checks that cannot run and why.
4. **Document:** update the closest relevant documentation, API contract, data model, and tests when behavior changes. Keep links valid and avoid duplicated requirements.
5. **Handoff:** summarize changed paths, behavior, validation, known risks, unresolved decisions, and the next dependency. Do not claim completion with failing or unrun required checks.

## Scope and approval gates

- Stop and request input for unresolved business rules, retention/legal requirements, identity provider or production credentials, project/department hierarchy semantics, data residency, Outlook/Jira tenant access, externally visible API compatibility, and production deployment choices.
- Never invent credentials, tenants, contractual facts, user/role assignments, source-of-truth data, or model/provider commitments. Use explicit test fixtures and interfaces in tests; never present them as production values.
- Authorization is **Authorization First, Retrieval Second, LLM Third**. Do not send unauthorized documents, chunks, metadata, or citations to retrieval or a model. Security scope changes need an explicit review.
- Generated summaries, extracted decisions/actions, risk scores, contractor evaluations, and reports are suggestions with provenance; do not convert them into authoritative records or trigger consequential actions without a defined approval path.
- Ask for product/security approval before changing the in-scope/out-of-scope boundary, NFR targets, ADR decisions, permission levels, or data classification.
- Do not add speculative infrastructure, services, dependencies, or application code to this documentation task. When proposing them later, label the proposal, rationale, alternatives, and decision owner.

## Proposed ownership boundaries

These are suggested boundaries for implementation; they do not prescribe a deployment topology:

| Boundary | Suggested ownership |
| --- | --- |
| Project 360 Core | Project types, projects, memberships, roles, status, KPI and schedule; project API and project DTOs |
| Document Intelligence | Document metadata/versions, file extraction, OCR/classification/tagging, SHA-256 deduplication and folder scan orchestration |
| Contracts | Contracts, amendments, guarantees, payments, deliverables and contract reports |
| Meeting Intelligence | Meeting metadata, attendees, files, transcripts, decisions and derived actions/risks |
| Action Management | Action lifecycle, owner, due date, provenance and action events |
| Email Intelligence | Outlook ingestion, email/attachment metadata, project classification and extracted action/decision candidates |
| Organization Knowledge | Organizations, departments, titles, responsibilities and approved organizational hierarchy |
| Knowledge & AI | Knowledge graph, authorization-filtered RAG, indexing, chat and citations |
| Reporting & Presentation | Report definitions/outputs, dashboard queries, Word/PDF/Excel/PowerPoint, diagrams and blueprints |
| Background Intelligence | Scheduled analysis, data validation, risk/opportunity detection and report preparation |
| Smart Worklist | Human review items for missing/unknown/conflicting data and their resolution history |
| Platform | API gateway, identity/authorization abstractions, audit, configuration and cross-cutting telemetry |

Suggested implementation roots, subject to repository stack approval: `src/` for application code, `tests/` for automated tests, `docs/` for product and engineering documentation. Do not introduce these directories until a code implementation is authorized.

## Engineering conventions

- Preserve the source terms and exact identifiers in the specification: SUB-01–SUB-13; ADR-001–ADR-010; phase names; entity names; statuses; and NFR values.
- Treat IDs, API routes, event names, module paths, and implementation details explicitly labeled “proposed” as starting contracts that require review before compatibility commitments.
- Use explicit DTOs/contracts at service boundaries; keep persistence entities separate from external API payloads. Validate inputs and enforce authorization in the owning service, not only in the UI.
- Every derived object should record source references, processing status/version, and timestamps where applicable; exact retention and provenance policy remains a decision gate.
- Maintain auditability for access and important mutations; never put secrets, access tokens, or sensitive document contents in logs.
- Keep Markdown links relative to the repository. Prefer one canonical home for each requirement and link to it elsewhere.

## Completion criteria

A task is complete only when its requested scope is implemented, related docs are updated, applicable checks pass, and the handoff reports exact results. For documentation changes, verify every relative link, preserve all primary-specification requirements, inspect `git diff` and `git status`, and record any unanswered decisions rather than fabricating resolutions.
