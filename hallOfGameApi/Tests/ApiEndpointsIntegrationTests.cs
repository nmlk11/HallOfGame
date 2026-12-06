using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using hallOfGameApi.Dtos;
using hallOfGameApi.Entities;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;

namespace hallOfGameApi.Tests;

[Collection(PostgresDatabaseCollection.CollectionName)]
public class ApiEndpointsIntegrationTests(PostgresDatabaseFixture fixture) : IAsyncLifetime
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() }
    };

    private WebApplicationFactory<Program>? _factory;
    private HttpClient _client = null!;

    public async Task InitializeAsync()
    {
        await fixture.ResetDatabaseAsync();

        _factory = new WebApplicationFactory<Program>()
            .WithWebHostBuilder(builder =>
            {
                builder.UseEnvironment("Testing");
                builder.ConfigureAppConfiguration((_, config) =>
                {
                    config.AddInMemoryCollection(new Dictionary<string, string?>
                    {
                        ["ConnectionStrings:DefaultConnection"] = fixture.ConnectionString
                    });
                });
            });

        _client = _factory.CreateClient();
    }

    public async Task DisposeAsync()
    {
        _client.Dispose();
        if (_factory is not null)
        {
            await _factory.DisposeAsync();
        }
    }

    [Fact]
    public async Task FullHttpWorkflow_BacklogToTimelineToHallOfFame_AndProblemDetailsOnValidationErrors()
    {
        // 1. Plattform & Studio über REST-Endpunkte anlegen
        var platformResp = await _client.PostAsJsonAsync(
            "/api/platforms",
            new SavePlatformDto("Steam Deck", "Valve", "Deck"),
            JsonOptions);
        var platformBody = await platformResp.Content.ReadAsStringAsync();
        Assert.True(platformResp.StatusCode == HttpStatusCode.Created, $"Status: {platformResp.StatusCode}, Body: {platformBody}");
        var platform = JsonSerializer.Deserialize<PlatformDto>(platformBody, JsonOptions);
        Assert.NotNull(platform);

        var studioResp = await _client.PostAsJsonAsync(
            "/api/companies",
            new SaveCompanyDto("Supergiant Games", IsStudio: true, IsPublisher: true, "USA"),
            JsonOptions);
        Assert.Equal(HttpStatusCode.Created, studioResp.StatusCode);
        var studio = await studioResp.Content.ReadFromJsonAsync<CompanyDto>(JsonOptions);
        Assert.NotNull(studio);

        // 2. Spiel ohne Startdatum im Backlog anlegen -> 201 Created
        var createBacklogResp = await _client.PostAsJsonAsync(
            "/api/games",
            new SaveGameDto(
                Title: "Hades II",
                Status: GameStatus.Backlog,
                StartDate: null,
                EndDate: null,
                PlatformId: platform.Id,
                StudioId: studio.Id,
                PublisherId: studio.Id,
                ReleaseYear: 2025,
                Genre: "Roguelike",
                CoverImageUrl: null,
                PlaytimeHours: null,
                Rating: null,
                Notes: "Auf dem Deck geplant"),
            JsonOptions);
        Assert.Equal(HttpStatusCode.Created, createBacklogResp.StatusCode);
        var createdGame = await createBacklogResp.Content.ReadFromJsonAsync<GameDto>(JsonOptions);
        Assert.NotNull(createdGame);

        // 3. Timeline ist noch leer, Backlog enthält Hades II
        var timelineBefore = await _client.GetFromJsonAsync<List<GameDto>>("/api/games?scope=timeline", JsonOptions);
        var backlogBefore = await _client.GetFromJsonAsync<List<GameDto>>("/api/games?scope=backlog", JsonOptions);
        Assert.NotNull(timelineBefore);
        Assert.Empty(timelineBefore);
        Assert.NotNull(backlogBefore);
        Assert.Single(backlogBefore);

        // 4. Ungültiger Promote-Versuch ohne Startdatum -> 400 ProblemDetails
        var invalidPromoteResp = await _client.PatchAsJsonAsync(
            $"/api/games/{createdGame.Id}/promote",
            new PromoteToTimelineDto(GameStatus.Running, StartDate: null, EndDate: null, PlatformId: platform.Id),
            JsonOptions);
        Assert.Equal(HttpStatusCode.BadRequest, invalidPromoteResp.StatusCode);
        var problem = await invalidPromoteResp.Content.ReadFromJsonAsync<ProblemDetails>(JsonOptions);
        Assert.NotNull(problem);
        Assert.Contains("Startdatum", problem.Detail);

        // 5. Gültiges Überführen in die Timeline -> 200 OK, gleiche ID
        var promoteResp = await _client.PatchAsJsonAsync(
            $"/api/games/{createdGame.Id}/promote",
            new PromoteToTimelineDto(GameStatus.HundredPercent, new DateOnly(2026, 4, 1), new DateOnly(2026, 4, 28), platform.Id),
            JsonOptions);
        Assert.Equal(HttpStatusCode.OK, promoteResp.StatusCode);

        var timelineAfter = await _client.GetFromJsonAsync<List<GameDto>>("/api/games?scope=timeline", JsonOptions);
        Assert.NotNull(timelineAfter);
        Assert.Single(timelineAfter);
        Assert.Equal(createdGame.Id, timelineAfter[0].Id);

        // 6. Platz 1 der Hall of Fame vergeben -> 200 OK
        var hofResp = await _client.PutAsJsonAsync(
            "/api/hall-of-fame/1",
            new AssignHallOfFameSlotDto(createdGame.Id),
            JsonOptions);
        Assert.Equal(HttpStatusCode.OK, hofResp.StatusCode);
        var slots = await hofResp.Content.ReadFromJsonAsync<List<HallOfFameSlotDto>>(JsonOptions);
        Assert.NotNull(slots);
        Assert.Equal(createdGame.Id, slots[0].Game?.Id);

        // 7. Löschversuch der verknüpften Plattform -> 409 Conflict
        var deletePlatformConflict = await _client.DeleteAsync($"/api/platforms/{platform.Id}");
        Assert.Equal(HttpStatusCode.Conflict, deletePlatformConflict.StatusCode);

        // 8. Spiel löschen -> 204 NoContent, danach lässt sich Plattform löschen
        var deleteGameResp = await _client.DeleteAsync($"/api/games/{createdGame.Id}");
        Assert.Equal(HttpStatusCode.NoContent, deleteGameResp.StatusCode);

        var deletePlatformOk = await _client.DeleteAsync($"/api/platforms/{platform.Id}");
        Assert.Equal(HttpStatusCode.NoContent, deletePlatformOk.StatusCode);
    }
}
