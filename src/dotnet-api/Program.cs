using Npgsql;
using ProjectIntelligence.Api.Authorization;
using ProjectIntelligence.Api.Services;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

var sqlHost = Environment.GetEnvironmentVariable("SQL_HOST") ?? "127.0.0.1";
var sqlDb = Environment.GetEnvironmentVariable("SQL_DB_NAME") ?? "project_intelligence";
var sqlUser = Environment.GetEnvironmentVariable("SQL_USER") ?? "postgres";
var sqlPassword = Environment.GetEnvironmentVariable("SQL_PASSWORD") ?? "";

var connBuilder = new NpgsqlConnectionStringBuilder
{
    Host = sqlHost,
    Database = sqlDb,
    Username = sqlUser,
    Password = sqlPassword
};

builder.Services.AddSingleton(_ => NpgsqlDataSource.Create(connBuilder.ConnectionString));
builder.Services.AddSingleton<IAuthorizationPolicyEngine, AuthorizationPolicyEngine>();
builder.Services.AddHttpClient<LlmRuntimeService>();

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.MapGet("/health", () => Results.Ok(new { status = "ok", runtime = "dotnet-8" }));
app.MapControllers();

app.Run();
