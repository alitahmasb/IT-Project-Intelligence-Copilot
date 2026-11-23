# API contract outline

## Status

The SPS specifies a .NET Core API Gateway but no API protocol, route naming, payloads, identity provider or wire compatibility. This document proposes REST/JSON as the initial client contract for review; gRPC is not required by the source. These routes, DTO names and statuses are proposals, not implemented endpoints.

## Proposed conventions

- Prefix: `/api/v1`; JSON DTOs use PascalCase in documentation and repository-standard serialization at implementation.
- The API derives the caller identity from the approved authentication mechanism; never trust a client-supplied user ID or access scope.
- Return standard HTTP status codes and a consistent `ProblemDetails`-style error body; exact error schema remains to be selected.
- Use pagination for collections, UTC ISO-8601 timestamps, opaque stable IDs, and explicit concurrency/idempotency behavior where needed.
- Validate authorization in API and owning service; recheck source authorization before returning RAG citations or exports.
- Do not return secrets, raw tokens, or unauthorized resource existence in error messages.

## Proposed endpoints and DTOs

| Method and route | Purpose | Request/response contract |
| --- | --- | --- |
| `POST /api/v1/projects` | Create project | `CreateProjectRequest` -> `ProjectResponse` |
| `GET /api/v1/projects` | List caller-visible projects | paged `ProjectSummaryResponse[]` |
| `GET /api/v1/projects/{projectId}` | Project 360 summary | `ProjectResponse` / `Project360Response` |
| `POST /api/v1/projects/{projectId}/members` | Assign member/role | `AssignProjectMemberRequest` -> `ProjectMemberResponse` |
| `GET /api/v1/projects/{projectId}/actions` | List project actions | paged `ActionResponse[]` |
| `POST /api/v1/projects/{projectId}/actions` | Create action | `CreateActionRequest` -> `ActionResponse` |
| `PATCH /api/v1/actions/{actionId}/status` | Change action status | `UpdateActionStatusRequest` -> `ActionResponse` |
| `POST /api/v1/projects/{projectId}/documents` | Register/ingest document | `DocumentIngestRequest` -> `DocumentResponse` |
| `POST /api/v1/projects/{projectId}/folder-scans` | Start manual scan | `FolderScanRequest` -> `FolderScanResponse` |
| `GET /api/v1/folder-scans/{scanId}` | Inspect scan status | `FolderScanResponse` |
| `POST /api/v1/projects/{projectId}/chat/queries` | Ask a project question | `ChatQueryRequest` -> `ChatAnswerResponse` |
| `GET /api/v1/projects/{projectId}/worklist` | List permitted work items | paged `WorklistItemResponse[]` |
| `POST /api/v1/worklist/{itemId}/resolve` | Resolve work item | `ResolveWorklistItemRequest` -> `WorklistItemResponse` |
| `POST /api/v1/projects/{projectId}/reports` | Request report generation | `CreateReportRequest` -> `ReportResponse` |
| `GET /api/v1/reports/{reportId}` | Read report metadata/status | `ReportResponse` |

## DTO fields (proposed minimum)

- `CreateProjectRequest`: `name`, `projectType`, optional approved descriptive fields; do not assume contract or budget fields are required for every type.
- `ProjectResponse`: `id`, `name`, `projectType`, `status`, authorized memberships/summary, `createdAt`, `updatedAt`.
- `AssignProjectMemberRequest`: `userId`, `roleId`; actor identity is not client-selected. Assignment authority must be approved.
- `CreateActionRequest`: `title`, `description`, optional `ownerId`, optional `dueAt`, `sourceReference`; project comes from route.
- `UpdateActionStatusRequest`: `status`, optional `reason`; allowed transitions require business rules.
- `DocumentIngestRequest`: source metadata and an approved upload/reference mechanism; never accept a client-asserted permission scope as authoritative.
- `FolderScanRequest`: approved folder reference and scan options; credentials are provisioned out-of-band and never sent in request body.
- `ChatQueryRequest`: `question` and optional explicitly permitted query context; caller identity and access scope come from server-side policy.
- `ChatAnswerResponse`: `answer`, `answerStatus`, `citations`, `asOf`, `traceId`. `CitationDto` includes accessible `documentId`, `versionId`, excerpt/reference and source location as approved.
- `ResolveWorklistItemRequest`: resolution action and corrected value/reference; reviewer identity comes from authentication and resolution is audited.
- `CreateReportRequest`: report type, project/scope and requested output format constrained by caller access and enabled capabilities.

## Authorization matrix

The exact role-to-action mapping is unresolved; enforce policy gates as follows:

| Operation | Minimum policy check |
| --- | --- |
| Project list/read | Only projects visible under Personal/Project/Department/Organization/System policy. |
| Project create/update | Authenticated actor plus approved create/update capability; validate requested scope server-side. |
| Member assignment | Approved project membership administration policy; cannot assign a role beyond actor's authority. |
| Action read/write | Access to the owning project/action and operation-specific permission; verify ownership/transition rules once approved. |
| Document ingest/read | Access to project and document operation; scan and ingestion act under an approved service identity and scope. |
| Chat/RAG | Resolve current policy first; send only authorized candidates to retrieval; revalidate every citation before response. |
| Worklist read/resolve | Access to both work item and its protected source; resolution requires authorized reviewer capability. |
| Report/export | Authorize every included source, filter to permitted data, and authorize the resulting artifact on every read/download. |
| Audit access | Separate approved audit-reader permission; never expose audit contents to ordinary project queries by default. |

Personal = creator only; Project = project members; Department = department managers; Organization = senior managers; System = administrators, as stated by the SPS. These are scope descriptions, not a full role/action matrix. Define precedence, membership proof, hierarchy and administrative exceptions before production.

## Events (internal proposal)

Suggested event names: `ProjectCreated`, `ProjectMemberAssigned`, `ActionCreated`, `ActionStatusChanged`, `DocumentIngestRequested`, `DocumentIngested`, `DocumentDuplicateDetected`, `FolderScanRequested`, `FolderScanCompleted`, `MeetingAnalysisCompleted`, `EmailIngested`, `WorklistItemCreated`, `WorklistItemResolved`, `RiskFindingCreated`, `ReportGenerated`.

Payloads should include event ID, schema version, occurred-at, aggregate ID, actor/service identity, correlation ID and source reference where appropriate. Avoid embedding document/email contents. Transport, retries, ordering, outbox/inbox and idempotency policy are not specified and must be decided before asynchronous integration.

## API error and security cases

- `401` when authentication is absent/invalid; `403` for a known caller lacking an operation, unless existence concealment policy requires a non-disclosing `404`.
- `400` for invalid payload/unsupported status; `404` for inaccessible or absent resources according to concealment policy; `409` for approved conflict/concurrency behavior.
- Do not return a citation that fails current authorization; fail closed if policy evaluation is unavailable.
- Log correlation identifiers and outcomes, not bearer tokens, raw sensitive prompts or protected source text.

## Open API decisions

Authentication protocol/provider, exact RBAC/ABAC evaluation and ABAP terminology, concealment behavior, pagination limits, upload/download mechanism, idempotency, concurrency, error schema, report formats, streaming chat, versioning/compatibility, rate limits and public vs internal endpoint boundaries.
