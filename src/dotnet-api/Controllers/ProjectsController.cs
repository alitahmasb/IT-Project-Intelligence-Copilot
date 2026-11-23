using Microsoft.AspNetCore.Mvc;
using Npgsql;
using ProjectIntelligence.Api.Authorization;
using ProjectIntelligence.Api.Contracts;
using ProjectIntelligence.Api.Services;

namespace ProjectIntelligence.Api.Controllers;

[ApiController]
[Route("api/v1")]
public sealed class ProjectsController : ControllerBase
{
    private readonly NpgsqlDataSource _db;
    private readonly IAuthorizationPolicyEngine _policy;
    private readonly LlmRuntimeService _llmRuntime;

    public ProjectsController(
        NpgsqlDataSource db,
        IAuthorizationPolicyEngine policy,
        LlmRuntimeService llmRuntime)
    {
        _db = db;
        _policy = policy;
        _llmRuntime = llmRuntime;
    }

    private UserPrincipal ResolvePrincipal()
    {
        // Claims are populated by the configured authentication middleware (OIDC / Firebase JWT).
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

        await using var cmd = _db.CreateCommand(
            """
            SELECT p.id, p.code, p.name, p.project_type, p.status, p.access_scope,
                   p.department, p.progress_pct, p.owner_uid, p.created_at, p.updated_at,
                   EXISTS(SELECT 1 FROM project_members pm WHERE pm.project_id = p.id AND pm.user_uid = $1) AS is_member
            FROM projects p
            ORDER BY p.updated_at DESC
            """);
        cmd.Parameters.AddWithValue(actor.Uid);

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

        await using var cmd = _db.CreateCommand(
            """
            INSERT INTO projects (code, name, project_type, access_scope, department, description, jira_keys, internal_budget, contractor_name, owner_uid)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
            RETURNING id, created_at, updated_at
            """);
        cmd.Parameters.AddWithValue(req.Code.Trim());
        cmd.Parameters.AddWithValue(req.Name.Trim());
        cmd.Parameters.AddWithValue(req.ProjectType.ToString());
        cmd.Parameters.AddWithValue(req.AccessScope.ToString());
        cmd.Parameters.AddWithValue(req.Department.Trim());
        cmd.Parameters.AddWithValue(req.Description ?? "");
        cmd.Parameters.AddWithValue(req.JiraKeys ?? "");
        cmd.Parameters.AddWithValue(req.InternalBudget ?? "");
        cmd.Parameters.AddWithValue(req.ContractorName ?? "");
        cmd.Parameters.AddWithValue(actor.Uid);

        await using var reader = await cmd.ExecuteReaderAsync(ct);
        await reader.ReadAsync(ct);

        var response = new ProjectResponse(
            reader.GetInt32(0),
            req.Code.Trim(),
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

        await using var cmd = _db.CreateCommand(
            """
            UPDATE actions
            SET status = $1, updated_at = NOW()
            WHERE id = $2
            RETURNING id, project_id, title, status, owner_name, due_date, is_ai_candidate, source_reference
            """);
        cmd.Parameters.AddWithValue(req.Status.ToString());
        cmd.Parameters.AddWithValue(actionId);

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

        // 1. Authorization First: collect ONLY authorized document IDs for this actor
        var allowedDocIds = new List<int>();
        await using (var docCmd = _db.CreateCommand(
            """
            SELECT d.id, d.access_scope, d.created_by_uid, p.department,
                   EXISTS(SELECT 1 FROM project_members pm WHERE pm.project_id = p.id AND pm.user_uid = $2) AS is_member
            FROM documents d
            JOIN projects p ON p.id = d.project_id
            WHERE d.project_id = $1 AND d.processing_status = 'Processed'
            """))
        {
            docCmd.Parameters.AddWithValue(projectId);
            docCmd.Parameters.AddWithValue(actor.Uid);
            await using var r = await docCmd.ExecuteReaderAsync(ct);
            while (await r.ReadAsync(ct))
            {
                var scope = Enum.TryParse<AccessScope>(r.GetString(1), out var s) ? s : AccessScope.Project;
                if (_policy.CanAccessScope(actor, scope, r.GetString(2), r.GetString(3), r.GetBoolean(4)))
                {
                    allowedDocIds.Add(r.GetInt32(0));
                }
            }
        }

        if (allowedDocIds.Count == 0)
        {
            var empty = await _llmRuntime.AnswerWithAuthorizedEvidenceAsync(actor, req.Question, Array.Empty<AuthorizedChunk>(), ct);
            return Ok(empty);
        }

        // 2. Retrieval Second: pgvector cosine similarity restricted strictly to allowedDocIds
        var queryEmbedding = await _llmRuntime.EmbedTextAsync(req.Question, ct);
        var vectorLiteral = "[" + string.Join(",", queryEmbedding.Select(v => v.ToString("G", System.Globalization.CultureInfo.InvariantCulture))) + "]";

        var chunks = new List<AuthorizedChunk>();
        await using (var chunkCmd = _db.CreateCommand(
            """
            SELECT c.id, c.document_id, c.version_id, d.title, c.access_scope, c.content,
                   1 - (c.embedding <=> $1::vector) AS similarity
            FROM document_chunks c
            JOIN documents d ON d.id = c.document_id
            WHERE c.project_id = $2
              AND c.document_id = ANY($3)
              AND c.embedding IS NOT NULL
            ORDER BY c.embedding <=> $1::vector
            LIMIT 6
            """))
        {
            chunkCmd.Parameters.AddWithValue(vectorLiteral);
            chunkCmd.Parameters.AddWithValue(projectId);
            chunkCmd.Parameters.AddWithValue(allowedDocIds.ToArray());
            await using var r = await chunkCmd.ExecuteReaderAsync(ct);
            while (await r.ReadAsync(ct))
            {
                chunks.Add(new AuthorizedChunk(
                    r.GetInt32(0),
                    r.GetInt32(1),
                    r.GetInt32(2),
                    r.GetString(3),
                    r.GetString(4),
                    r.GetString(5),
                    r.GetDouble(6)
                ));
            }
        }

        // 3. LLM Third: grounded generation + citations
        var answer = await _llmRuntime.AnswerWithAuthorizedEvidenceAsync(actor, req.Question, chunks, ct);
        return Ok(answer);
    }
}
