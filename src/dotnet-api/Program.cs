using Microsoft.Data.SqlClient;
using ProjectIntelligence.Api.Authorization;
using ProjectIntelligence.Api.Services;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

// ADR-011: SQL Server is the authoritative relational system of record (no PostgreSQL/pgvector).
var explicitConnString =
    builder.Configuration.GetConnectionString("SqlServer") ??
    Environment.GetEnvironmentVariable("SQLSERVER_CONNECTION_STRING");

string connectionString;
if (!string.IsNullOrWhiteSpace(explicitConnString))
{
    connectionString = explicitConnString;
}
else
{
    var sqlHost = Environment.GetEnvironmentVariable("SQL_HOST") ?? "127.0.0.1";
    var sqlDb = Environment.GetEnvironmentVariable("SQL_DB_NAME") ?? "ProjectIntelligence";
    var sqlUser = Environment.GetEnvironmentVariable("SQL_USER") ?? "";
    var sqlPassword = Environment.GetEnvironmentVariable("SQL_PASSWORD") ?? "";
    var trustCert = string.Equals(
        Environment.GetEnvironmentVariable("SQL_TRUST_SERVER_CERTIFICATE"),
        "true",
        StringComparison.OrdinalIgnoreCase);

    var csb = new SqlConnectionStringBuilder
    {
        DataSource = sqlHost,
        InitialCatalog = sqlDb,
        TrustServerCertificate = trustCert,
        Encrypt = true
    };
    if (!string.IsNullOrWhiteSpace(sqlUser))
    {
        csb.UserID = sqlUser;
        csb.Password = sqlPassword;
    }
    else
    {
        csb.IntegratedSecurity = true;
    }
    connectionString = csb.ConnectionString;
}

builder.Services.AddSingleton(new SqlServerConnectionFactory(connectionString));
builder.Services.AddSingleton<IAuthorizationPolicyEngine, AuthorizationPolicyEngine>();
builder.Services.AddHttpClient<LlmRuntimeService>();

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.MapGet("/health", () => Results.Ok(new
{
    status = "ok",
    runtime = "dotnet-8",
    persistence = "sqlserver",
    vectorBoundary = "separate-python-service"
}));
app.MapControllers();

app.Run();

public sealed class SqlServerConnectionFactory
{
    private readonly string _connectionString;

    public SqlServerConnectionFactory(string connectionString)
    {
        _connectionString = connectionString;
    }

    public SqlConnection CreateConnection() => new(_connectionString);
}
