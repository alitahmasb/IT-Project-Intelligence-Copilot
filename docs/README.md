# Documentation index

This documentation set translates the Enterprise IT Project Intelligence Copilot Software Production Specification (SPS), version 1.0, into a repository-ready product and engineering baseline. It is the implementation starting point, not a record that infrastructure or unresolved business policies have already been approved.

## Start here

- [Product vision, goals, scope and constraints](product/vision-and-scope.md)
- [Implementation backlog and first vertical slice](implementation/backlog.md)
- [Solution architecture and proposed module boundaries](architecture/solution-architecture.md)
- [Security model and authorization-first RAG](security/security-model.md)
- [Development setup and agent handoff workflow](development/setup-and-workflows.md)

## Product

- [Vision, scope, personas and success metrics](product/vision-and-scope.md)
- [Epics and user stories](product/user-stories.md)

## Architecture

- [Solution architecture, integrations and ADR summary](architecture/solution-architecture.md)
- [Data model and relationships](architecture/data-model.md)
- [API contract outline](architecture/api-contract.md)

## Implementation and operations

- [Phased roadmap and dependencies](implementation/roadmap.md)
- [Implementation-ready backlog](implementation/backlog.md)
- [Security model](security/security-model.md)
- [Test strategy](testing/test-strategy.md)
- [Development setup, branching and workflows](development/setup-and-workflows.md)

## Agent entry points

- Repository-wide rules: [`/AGENTS.md`](../AGENTS.md)
- GitHub Copilot: [`/.github/copilot-instructions.md`](../.github/copilot-instructions.md)
- Gemini CLI/agent: [`/GEMINI.md`](../GEMINI.md)

## Source and terminology

The source is the supplied **Enterprise IT Project Intelligence Copilot — Software Production Specification (SPS), version 1.0**, in Persian. Its named entities, subsystem IDs, ADR IDs, phase names, scope, and NFR targets are preserved. “RBAC” and “ABAC” are in the SPS. “ABAP” is not defined there and is not assumed to be an authorization model; see the [security decision notes](security/security-model.md#authorization-vocabulary-and-open-decisions).
