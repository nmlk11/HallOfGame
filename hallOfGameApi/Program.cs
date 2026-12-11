using System.Text.Json.Serialization;
using hallOfGameApi.Data;
using hallOfGameApi.HealthChecks;
using hallOfGameApi.Middleware;
using hallOfGameApi.Options;
using hallOfGameApi.Services;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddDbContext<AppDbContext>((sp, options) =>
{
    var configuration = sp.GetRequiredService<IConfiguration>();
    var connectionString = configuration.GetConnectionString("DefaultConnection");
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

    options.UseNpgsql(connectionString, npgsql =>
        npgsql.MigrationsHistoryTable(AppDbContext.MigrationsHistoryTableName, AppDbContext.SchemaName));
});

builder.Services.Configure<IgdbOptions>(builder.Configuration.GetSection(IgdbOptions.SectionName));

builder.Services.AddHttpClient(IgdbTokenService.HttpClientName, (sp, client) =>
{
    var timeoutSeconds = Math.Clamp(sp.GetRequiredService<IOptions<IgdbOptions>>().Value.TimeoutSeconds, 3, 60);
    client.Timeout = TimeSpan.FromSeconds(timeoutSeconds);
});

builder.Services.AddHttpClient(IgdbService.HttpClientName, (sp, client) =>
{
    var timeoutSeconds = Math.Clamp(sp.GetRequiredService<IOptions<IgdbOptions>>().Value.TimeoutSeconds, 3, 60);
    client.Timeout = TimeSpan.FromSeconds(timeoutSeconds);
});

builder.Services.AddHttpClient(CoverDownloadService.HttpClientName, (sp, client) =>
{
    var timeoutSeconds = Math.Clamp(sp.GetRequiredService<IOptions<IgdbOptions>>().Value.TimeoutSeconds, 3, 60);
    client.Timeout = TimeSpan.FromSeconds(timeoutSeconds);
}).ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler
{
    AllowAutoRedirect = false
});

builder.Services.AddSingleton<IHostAddressResolver, DnsHostAddressResolver>();
builder.Services.AddSingleton<IIgdbTokenService, IgdbTokenService>();
builder.Services.AddScoped<IIgdbService, IgdbService>();
builder.Services.AddScoped<ICoverDownloadService, CoverDownloadService>();

builder.Services.AddScoped<IGameService, GameService>();
builder.Services.AddScoped<IHallOfFameService, HallOfFameService>();
builder.Services.AddScoped<IPlatformService, PlatformService>();
builder.Services.AddScoped<ICompanyService, CompanyService>();

builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<DomainExceptionHandler>();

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

builder.Services.AddHealthChecks()
    .AddCheck<DatabaseHealthCheck>("postgresql", tags: ["ready"]);

builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    options.KnownIPNetworks.Clear();
    options.KnownProxies.Clear();
});

builder.Services.AddOpenApi();

var app = builder.Build();

if (app.Configuration.GetValue<bool>("Database:AutoMigrate"))
{
    using var scope = app.Services.CreateScope();
    var logger = scope.ServiceProvider.GetRequiredService<ILogger<Program>>();
    var dbContext = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    logger.LogInformation("Database:AutoMigrate ist aktiviert – führe ausstehende EF-Core-Migrationen aus...");
    await dbContext.Database.MigrateAsync();
    logger.LogInformation("EF-Core-Migrationen erfolgreich abgeschlossen.");
}

app.UseForwardedHeaders();
app.UseExceptionHandler();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseCors();

var indexFile = app.Environment.WebRootFileProvider.GetFileInfo("index.html");
if (indexFile.Exists)
{
    app.UseDefaultFiles();
    app.UseStaticFiles();
}

app.MapHealthChecks("/health/live", new HealthCheckOptions
{
    Predicate = _ => false
});

app.MapHealthChecks("/health/ready", new HealthCheckOptions
{
    Predicate = registration => registration.Tags.Contains("ready")
});

app.MapControllers();

if (indexFile.Exists)
{
    app.MapFallback(context =>
    {
        if (context.Request.Path.StartsWithSegments("/api") ||
            context.Request.Path.StartsWithSegments("/health"))
        {
            context.Response.StatusCode = StatusCodes.Status404NotFound;
            return Task.CompletedTask;
        }

        context.Response.ContentType = "text/html; charset=utf-8";
        return context.Response.SendFileAsync(indexFile);
    });
}

await app.RunAsync();

public partial class Program;
