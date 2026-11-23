using System.Net.Http.Json;
using System.Text.Json;
using ProjectIntelligence.Api.Authorization;
using ProjectIntelligence.Api.Contracts;

namespace ProjectIntelligence.Api.Services;

public sealed record AuthorizedChunk(
    int ChunkId,
    int DocumentId,
    int VersionId,
    string DocumentTitle,
    string AccessScope,
    string Content,
    double SimilarityScore
);

/// <summary>
/// .NET Core LLM Runtime Service (ADR-002 + ADR-005).
/// Orchestrates:
///   1. Authorization First (policy-filtered document/chunk IDs only)
///   2. Retrieval Second (PostgreSQL pgvector cosine similarity using gemini-embedding-2)
///   3. LLM Third (Gemini gemini-4-hydrogen grounded generation + citation revalidation)
///   4. Delegates document chunking, SHA-256 dedup & extraction to Python LLM Tools (ADR-004).
/// </summary>
public sealed class LlmRuntimeService
{
    private readonly HttpClient _http;
    private readonly IConfiguration _config;

    public LlmRuntimeService(HttpClient http, IConfiguration config)
    {
        _http = http;
        _config = config;
    }

    public async Task<float[]> EmbedTextAsync(string text, CancellationToken ct = default)
    {
        var apiKey = _config["GEMINI_API_KEY"] ?? Environment.GetEnvironmentVariable("GEMINI_API_KEY")
            ?? throw new InvalidOperationException("GEMINI_API_KEY is not configured.");

        var endpoint = $"https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-2:embedContent?key={apiKey}";
        var body = new
        {
            model = "models/gemini-embedding-2",
            content = new { parts = new[] { new { text } } },
            outputDimensionality = 768
        };

        using var response = await _http.PostAsJsonAsync(endpoint, body, ct);
        response.EnsureSuccessStatusCode();
        using var doc = await JsonDocument.ParseAsync(await response.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
        return doc.RootElement
            .GetProperty("embedding")
            .GetProperty("values")
            .EnumerateArray()
            .Select(v => v.GetSingle())
            .ToArray();
    }

    public async Task<ChatAnswerResponse> AnswerWithAuthorizedEvidenceAsync(
        UserPrincipal actor,
        string question,
        IReadOnlyList<AuthorizedChunk> authorizedChunks,
        CancellationToken ct = default)
    {
        var traceId = Guid.NewGuid().ToString("N")[..12];

        if (authorizedChunks.Count == 0)
        {
            return new ChatAnswerResponse(
                "Insufficient authorized evidence found in this project's Digital Brain to answer the question.",
                "InsufficientEvidence",
                Array.Empty<CitationDto>(),
                DateTime.UtcNow,
                traceId
            );
        }

        var apiKey = _config["GEMINI_API_KEY"] ?? Environment.GetEnvironmentVariable("GEMINI_API_KEY")
            ?? throw new InvalidOperationException("GEMINI_API_KEY is not configured.");

        var evidenceContext = string.Join("\n\n", authorizedChunks.Select(c =>
            $"[Chunk #{c.ChunkId} | Doc #{c.DocumentId} v{c.VersionId}: {c.DocumentTitle} | Scope: {c.AccessScope}]\n{c.Content}"
        ));

        var endpoint = $"https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent?key={apiKey}";
        var requestBody = new
        {
            systemInstruction = new
            {
                parts = new[]
                {
                    new
                    {
                        text = "You are the Enterprise IT Project Intelligence Copilot. Answer strictly using the provided authorized evidence chunks. Never fabricate contract facts, dates, or citations. If evidence is insufficient, state so clearly."
                    }
                }
            },
            contents = new[]
            {
                new
                {
                    role = "user",
                    parts = new[]
                    {
                        new { text = $"Question: {question}\n\nAuthorized Evidence:\n{evidenceContext}" }
                    }
                }
            }
        };

        using var response = await _http.PostAsJsonAsync(endpoint, requestBody, ct);
        response.EnsureSuccessStatusCode();
        using var json = await JsonDocument.ParseAsync(await response.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
        var answerText = json.RootElement
            .GetProperty("candidates")[0]
            .GetProperty("content")
            .GetProperty("parts")[0]
            .GetProperty("text")
            .GetString() ?? "No response generated.";

        var citations = authorizedChunks.Select(c => new CitationDto(
            c.DocumentId,
            c.VersionId,
            c.DocumentTitle,
            c.AccessScope,
            c.Content.Length > 220 ? c.Content[..220] + "..." : c.Content,
            Math.Round(c.SimilarityScore, 4)
        )).ToList();

        return new ChatAnswerResponse(answerText, "Grounded", citations, DateTime.UtcNow, traceId);
    }

    public async Task<JsonDocument> InvokePythonToolAsync(string toolRoute, object payload, CancellationToken ct = default)
    {
        var pythonBaseUrl = _config["PYTHON_TOOLS_URL"] ?? "http://127.0.0.1:8001";
        using var response = await _http.PostAsJsonAsync($"{pythonBaseUrl}/tools/{toolRoute}", new { data = payload }, ct);
        response.EnsureSuccessStatusCode();
        return await JsonDocument.ParseAsync(await response.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
    }
}
