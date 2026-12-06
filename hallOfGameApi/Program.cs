using System.Text.Json.Serialization;
using hallOfGameApi.Data;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

var connectionString = builder.Configuration.GetConnectionString("DefaultConnection");
if (string.IsNullOrWhiteSpace(connectionString) && EF.IsDesignTime)
{
    connectionString = "Host=localhost;Port=5432;Database=hall_of_game_design;Username=postgres;Password=postgres";
}

if (string.IsNullOrWhiteSpace(connectionString))
{
    throw new InvalidOperationException(
        "Der Connection-String 'ConnectionStrings:DefaultConnection' fehlt. " +
        "Bitte über User Secrets (`dotnet user-secrets set \"ConnectionStrings:DefaultConnection\" ...`) " +
        "oder die Umgebungsvariable `ConnectionStrings__DefaultConnection` konfigurieren.");
}

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(connectionString, npgsql =>
        npgsql.MigrationsHistoryTable(AppDbContext.MigrationsHistoryTableName, AppDbContext.SchemaName)));

builder.Services.AddControllers()
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter());
    });

var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()
    ?? ["http://localhost:5173"];

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
    {
        policy.WithOrigins(allowedOrigins)
            .AllowAnyHeader()
            .AllowAnyMethod();
    });
});

builder.Services.AddOpenApi();

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseCors();
app.MapControllers();

app.Run();
