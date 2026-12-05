using System.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using ProjectIntelligence.Api.Authorization;
using ProjectIntelligence.Api.Contracts;
using ProjectIntelligence.Api.Services;

namespace ProjectIntelligence.Api.Controllers;

[ApiController]
[Route("api/v1")]
public sealed class ProjectsController : ControllerBase
{
    private readonly SqlServerConnectionFactory _dbFactory;
    private readonly IAuthorizationPolicyEngine _policy;
    private readonly LlmRuntimeService _llmRuntime;

    public ProjectsController(
        SqlServerConnectionFactory dbFactory,
        IAuthorizationPolicyEngine policy,
        LlmRuntimeService llmRuntime)
    {
        _dbFactory = dbFactory;
        _policy = policy;
        _llmRuntime = llmRuntime;
    }

    private UserPrincipal ResolvePrincipal()
    {
        // Claims are populated by the configured authentication middleware (OIDC / Entra / ADFS).
        var uid = User.FindFirst("sub")?.Value ?? User.FindFirst("user_id")?.Value ?? "";
        var email = User.FindFirst("email")?.Value ?? "";
        var role = User.FindFirst("role")?.Value ?? "ProjectMember";
        var dept = User.FindFirst("department")?.Value ?? "Enterprise IT";
        return new UserPrincipal(uid, email, role, dept, "Headquarters");
    }

    [HttpGet("projects")]
    public async Task<IActionResult> ListProjects(CancellationToken ct)
    {
        var actor = ResolvePrincipal();
        if (string.IsNullOrWhiteSpace(actor.Uid)) return Unauthorized();

        await using var conn = _dbFactory.CreateConnection();
        await conn.OpenAsync(ct);

        await using var cmd = new SqlCommand(
            """
            SELECT p.id, p.code, p.name, p.project_type, p.status, p.access_scope,
                   p.department, p.progress_pct, p.owner_uid, p.created_at, p.updated_at,
                   CASE WHEN EXISTS (
                       SELECT 1 FROM project_members pm
                       WHERE pm.project_id = p.id AND pm.user_uid = @ActorUid
                   ) THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END AS is_member
            FROM projects p
            ORDER BY p.updated_at DESC;
            """,
            conn);
        cmd.Parameters.Add("@ActorUid", SqlDbType.NVarChar, 128).Value = actor.Uid;

        var items = new List<ProjectResponse>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            var scope = Enum.TryParse<AccessScope>(reader.GetString(5), out var parsed) ? parsed : AccessScope.Project;
            var ownerUid = reader.GetString(8);
            var dept = reader.GetString(6);
            var isMember = reader.GetBoolean(11);

            if (_policy.CanAccessScope(actor, scope, ownerUid, dept, isMember))
            {
                items.Add(new ProjectResponse(
                    reader.GetInt32(0),
                    reader.GetString(1),
                    reader.GetString(2),
                    reader.GetString(3),
                    reader.GetString(4),
                    reader.GetString(5),
                    dept,
                    reader.GetInt32(7),
                    reader.GetDateTime(9),
                    reader.GetDateTime(10)
                ));
            }
        }

        return Ok(new { items, count = items.Count });
    }

    [HttpPost("projects")]
    public async Task<IActionResult> CreateProject([FromBody] CreateProjectRequest req, CancellationToken ct)
    {
        var actor = ResolvePrincipal();
        if (string.IsNullOrWhiteSpace(actor.Uid)) return Unauthorized();
        if (string.IsNullOrWhiteSpace(req.Name) || string.IsNullOrWhiteSpace(req.Code))
            return BadRequest(new ProblemDetails { Title = "Code and Name are required." });

        await using var conn = _dbFactory.CreateConnection();
        await conn.OpenAsync(ct);

        await using var cmd = new SqlCommand(
            """
            INSERT INTO projects (
                code, name, project_type, status, approval_status, source_channel,
                access_scope, department, description, jira_keys, internal_budget, contractor_name, owner_uid
            )
            OUTPUT INSERTED.id, INSERTED.created_at, INSERTED.updated_at
            VALUES (
                @Code, @Name, @ProjectType, 'Active', 'PendingApproval', 'Web',
                @AccessScope, @Department, @Description, @JiraKeys, @InternalBudget, @ContractorName, @OwnerUid
            );
            """,
            conn);
        cmd.Parameters.Add("@Code", SqlDbType.NVarChar, 64).Value = req.Code.Trim().ToUpperInvariant();
        cmd.Parameters.Add("@Name", SqlDbType.NVarChar, 256).Value = req.Name.Trim();
        cmd.Parameters.Add("@ProjectType", SqlDbType.NVarChar, 32).Value = req.ProjectType.ToString();
        cmd.Parameters.Add("@AccessScope", SqlDbType.NVarChar, 32).Value = req.AccessScope.ToString();
        cmd.Parameters.Add("@Department", SqlDbType.NVarChar, 128).Value = req.Department.Trim();
        cmd.Parameters.Add("@Description", SqlDbType.NVarChar, -1).Value = req.Description ?? "";
        cmd.Parameters.Add("@JiraKeys", SqlDbType.NVarChar, 256).Value = req.JiraKeys ?? "";
        cmd.Parameters.Add("@InternalBudget", SqlDbType.NVarChar, 128).Value = req.InternalBudget ?? "";
        cmd.Parameters.Add("@ContractorName", SqlDbType.NVarChar, 256).Value = req.ContractorName ?? "";
        cmd.Parameters.Add("@OwnerUid", SqlDbType.NVarChar, 128).Value = actor.Uid;

        await using var reader = await cmd.ExecuteReaderAsync(ct);
        await reader.ReadAsync(ct);

        var response = new ProjectResponse(
            reader.GetInt32(0),
            req.Code.Trim().ToUpperInvariant(),
            req.Name.Trim(),
            req.ProjectType.ToString(),
            "Active",
            req.AccessScope.ToString(),
            req.Department.Trim(),
            0,
            reader.GetDateTime(1),
            reader.GetDateTime(2)
        );

        return CreatedAtAction(nameof(ListProjects), new { id = response.Id }, response);
    }

    [HttpPatch("actions/{actionId:int}/status")]
    public async Task<IActionResult> UpdateActionStatus(int actionId, [FromBody] UpdateActionStatusRequest req, CancellationToken ct)
    {
        var actor = ResolvePrincipal();
        if (string.IsNullOrWhiteSpace(actor.Uid)) return Unauthorized();

        await using var conn = _dbFactory.CreateConnection();
        await conn.OpenAsync(ct);

        // Authorization First: verify caller can access the parent project before modifying action state
        await using (var authCmd = new SqlCommand(
            """
            SELECT p.access_scope, p.owner_uid, p.department,
                   CASE WHEN EXISTS (
                       SELECT 1 FROM project_members pm
                       WHERE pm.project_id = p.id AND pm.user_uid = @ActorUid
                   ) THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END AS is_member
            FROM actions a
            JOIN projects p ON p.id = a.project_id
            WHERE a.id = @ActionId;
            """,
            conn))
        {
            authCmd.Parameters.Add("@ActionId", SqlDbType.Int).Value = actionId;
            authCmd.Parameters.Add("@ActorUid", SqlDbType.NVarChar, 128).Value = actor.Uid;
            await using var authReader = await authCmd.ExecuteReaderAsync(ct);
            if (!await authReader.ReadAsync(ct)) return NotFound();

            var scope = Enum.TryParse<AccessScope>(authReader.GetString(0), out var parsed) ? parsed : AccessScope.Project;
            if (!_policy.CanAccessScope(actor, scope, authReader.GetString(1), authReader.GetString(2), authReader.GetBoolean(3)))
            {
                return NotFound();
            }
        }

        await using var cmd = new SqlCommand(
            """
            UPDATE actions
            SET status = @Status, updated_at = SYSUTCDATETIME()
            OUTPUT INSERTED.id, INSERTED.project_id, INSERTED.title, INSERTED.status,
                   INSERTED.owner_name, INSERTED.due_date, INSERTED.is_ai_candidate, INSERTED.source_reference
            WHERE id = @ActionId;
            """,
            conn);
        cmd.Parameters.Add("@Status", SqlDbType.NVarChar, 32).Value = req.Status.ToString();
        cmd.Parameters.Add("@ActionId", SqlDbType.Int).Value = actionId;

        await using var reader = await cmd.ExecuteReaderAsync(ct);
        if (!await reader.ReadAsync(ct)) return NotFound();

        return Ok(new ActionResponse(
            reader.GetInt32(0),
            reader.GetInt32(1),
            reader.GetString(2),
            reader.GetString(3),
            reader.GetString(4),
            reader.GetString(5),
            reader.GetBoolean(6),
            reader.GetString(7)
        ));
    }

    [HttpPost("projects/{projectId:int}/chat/queries")]
    public async Task<IActionResult> QueryProjectBrain(int projectId, [FromBody] ChatQueryRequest req, CancellationToken ct)
    {
        var actor = ResolvePrincipal();
        if (string.IsNullOrWhiteSpace(actor.Uid)) return Unauthorized();
        if (string.IsNullOrWhiteSpace(req.Question))
            return BadRequest(new ProblemDetails { Title = "Question is required." });

        await using var conn = _dbFactory.CreateConnection();
        await conn.OpenAsync(ct);

        // 1. Authorization First (SQL Server): collect ONLY authorized document IDs for this actor
        var authorizedDocTitles = new Dictionary<int, string>();
        await using (var docCmd = new SqlCommand(
            """
            SELECT d.id, d.title, d.access_scope, d.created_by_uid, p.department,
                   CASE WHEN EXISTS (
                       SELECT 1 FROM project_members pm
                       WHERE pm.project_id = p.id AND pm.user_uid = @ActorUid
                   ) THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END AS is_member
            FROM documents d
            JOIN projects p ON p.id = d.project_id
            WHERE d.project_id = @ProjectId AND d.processing_status = 'Processed';
            """,
            conn))
        {
            docCmd.Parameters.Add("@ProjectId", SqlDbType.Int).Value = projectId;
            docCmd.Parameters.Add("@ActorUid", SqlDbType.NVarChar, 128).Value = actor.Uid;
            await using var r = await docCmd.ExecuteReaderAsync(ct);
            while (await r.ReadAsync(ct))
            {
                var scope = Enum.TryParse<AccessScope>(r.GetString(2), out var s) ? s : AccessScope.Project;
                if (_policy.CanAccessScope(actor, scope, r.GetString(3), r.GetString(4), r.GetBoolean(5)))
                {
                    authorizedDocTitles[r.GetInt32(0)] = r.GetString(1);
                }
            }
        }

        if (authorizedDocTitles.Count == 0)
        {
            var empty = await _llmRuntime.AnswerWithAuthorizedEvidenceAsync(
                actor,
                req.Question,
                Array.Empty<AuthorizedChunk>(),
                ct);
            return Ok(empty);
        }

        // 2. Retrieval Second (ADR-011 / ADR-012): embed via Ollama 1024d, query separate Python SQLite+sqlite-vec store
        var queryEmbedding = await _llmRuntime.EmbedTextAsync(req.Question, ct);
        var chunks = await _llmRuntime.SearchAuthorizedVectorsAsync(
            projectId,
            queryEmbedding,
            authorizedDocTitles,
            topK: 6,
            ct);

        // 3. LLM Third: grounded generation via local Ollama qwen3.5:4b with revalidated citations
        var answer = await _llmRuntime.AnswerWithAuthorizedEvidenceAsync(actor, req.Question, chunks, ct);
        return Ok(answer);
    }
}
