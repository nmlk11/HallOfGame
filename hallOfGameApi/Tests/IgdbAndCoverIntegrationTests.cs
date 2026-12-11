using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using hallOfGameApi.Dtos;
using hallOfGameApi.Entities;
using hallOfGameApi.Services;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace hallOfGameApi.Tests;

[Collection(PostgresDatabaseCollection.CollectionName)]
public class IgdbAndCoverIntegrationTests(PostgresDatabaseFixture fixture) : IAsyncLifetime
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() }
    };

    private static readonly byte[] FakeJpegBytes = [0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46];

    public Task InitializeAsync() => fixture.ResetDatabaseAsync();

    public Task DisposeAsync() => Task.CompletedTask;

    [Fact]
    public async Task IgdbEndpoints_WhenNotConfigured_ReturnDisabledAnd503OnSearch()
    {
        await using var factory = CreateFactory(igdbConfigured: false, new StubHttpMessageHandler((_, _) =>
            throw new InvalidOperationException("Keine externen HTTP-Aufrufe erwartet.")));
        using var client = factory.CreateClient();

        var status = await client.GetFromJsonAsync<IgdbStatusDto>("/api/integrations/igdb/status", JsonOptions);
        Assert.NotNull(status);
        Assert.False(status.Enabled);

        var searchResp = await client.GetAsync("/api/integrations/igdb/search?query=Elden");
        Assert.Equal(HttpStatusCode.ServiceUnavailable, searchResp.StatusCode);
    }

    [Fact]
    public async Task IgdbSearchAndDetails_CachesOAuthToken_RetriesOn401_AndMatchesMasterData()
    {
        var tokenRequestCount = 0;
        var igdbRequestCount = 0;
        var simulateExpiredTokenOnce = true;

        var handler = new StubHttpMessageHandler(async (request, ct) =>
        {
            var url = request.RequestUri!.ToString();

            if (url.StartsWith("https://id.twitch.tv/oauth2/token", StringComparison.OrdinalIgnoreCase))
            {
                tokenRequestCount++;
                var payload = JsonSerializer.Serialize(new
                {
                    access_token = $"token-{tokenRequestCount}",
                    expires_in = 3600,
                    token_type = "bearer"
                });
                return new HttpResponseMessage(HttpStatusCode.OK)
                {
                    Content = new StringContent(payload, Encoding.UTF8, "application/json")
                };
            }

            if (url.StartsWith("https://api.igdb.com/v4/games", StringComparison.OrdinalIgnoreCase))
            {
                igdbRequestCount++;
                var body = await request.Content!.ReadAsStringAsync(ct);

                Assert.True(request.Headers.TryGetValues("Client-ID", out var clientIds));
                Assert.Equal("test-client-id", clientIds.Single());

                if (body.Contains("search \"Elden Ring\"", StringComparison.Ordinal))
                {
                    Assert.Contains("where category = null | category = (0, 8, 9, 10, 11);", body);
                    var json = """
                        [
                          {
                            "id": 119133,
                            "name": "Elden Ring",
                            "first_release_date": 1645747200,
                            "category": 0,
                            "cover": { "image_id": "co4jni" },
                            "platforms": [{ "name": "PlayStation 5" }, { "name": "PC (Microsoft Windows)" }],
                            "genres": [{ "name": "Role-playing (RPG)" }, { "name": "Adventure" }]
                          }
                        ]
                        """;
                    return new HttpResponseMessage(HttpStatusCode.OK)
                    {
                        Content = new StringContent(json, Encoding.UTF8, "application/json")
                    };
                }

                if (body.Contains("where id = 119133;", StringComparison.Ordinal))
                {
                    if (simulateExpiredTokenOnce)
                    {
                        simulateExpiredTokenOnce = false;
                        return new HttpResponseMessage(HttpStatusCode.Unauthorized);
                    }

                    Assert.Equal("token-2", request.Headers.Authorization?.Parameter);

                    var json = """
                        [
                          {
                            "id": 119133,
                            "name": "Elden Ring",
                            "first_release_date": 1645747200,
                            "cover": { "image_id": "co4jni" },
                            "genres": [{ "name": "Role-playing (RPG)" }, { "name": "Adventure" }],
                            "platforms": [
                              { "name": "PlayStation 5", "abbreviation": "PS5" },
                              { "name": "PC (Microsoft Windows)", "abbreviation": "PC" }
                            ],
                            "involved_companies": [
                              { "developer": true, "publisher": false, "company": { "name": "FromSoftware" } },
                              { "developer": false, "publisher": true, "company": { "name": "Bandai Namco Entertainment" } }
                            ]
                          }
                        ]
                        """;
                    return new HttpResponseMessage(HttpStatusCode.OK)
                    {
                        Content = new StringContent(json, Encoding.UTF8, "application/json")
                    };
                }
            }

            return new HttpResponseMessage(HttpStatusCode.NotFound);
        });

        await using var factory = CreateFactory(igdbConfigured: true, handler);
        using var client = factory.CreateClient();

        // Bestehende Plattform & Firma anlegen, um Matching zu testen
        var ps5Resp = await client.PostAsJsonAsync("/api/platforms", new SavePlatformDto("PlayStation 5", "Sony", "PS5"), JsonOptions);
        var ps5 = await ps5Resp.Content.ReadFromJsonAsync<PlatformDto>(JsonOptions);
        Assert.NotNull(ps5);

        var fromResp = await client.PostAsJsonAsync("/api/companies", new SaveCompanyDto("fromsoftware", IsStudio: true, IsPublisher: false, "Japan"), JsonOptions);
        var fromSoftware = await fromResp.Content.ReadFromJsonAsync<CompanyDto>(JsonOptions);
        Assert.NotNull(fromSoftware);

        var status = await client.GetFromJsonAsync<IgdbStatusDto>("/api/integrations/igdb/status", JsonOptions);
        Assert.NotNull(status);
        Assert.True(status.Enabled);

        // 1. Suche (mainGamesOnly=true) -> holt Token #1
        var searchResults = await client.GetFromJsonAsync<List<IgdbSearchResultDto>>(
            "/api/integrations/igdb/search?query=Elden%20Ring&mainGamesOnly=true",
            JsonOptions);
        Assert.NotNull(searchResults);
        var first = Assert.Single(searchResults);
        Assert.Equal(119133, first.IgdbId);
        Assert.Equal(2022, first.ReleaseYear);
        Assert.Equal("https://images.igdb.com/igdb/image/upload/t_cover_small/co4jni.jpg", first.CoverThumbnailUrl);
        Assert.Equal(1, tokenRequestCount);

        // 2. Details -> erster Versuch 401 -> automatischer Token-Refresh (#2) & Retry
        var details = await client.GetFromJsonAsync<IgdbGameDetailsDto>("/api/integrations/igdb/games/119133", JsonOptions);
        Assert.NotNull(details);
        Assert.Equal("Elden Ring", details.Title);
        Assert.Equal("Role-playing (RPG), Adventure", details.Genre);
        Assert.Equal("https://images.igdb.com/igdb/image/upload/t_cover_big_2x/co4jni.jpg", details.CoverImageUrl);
        Assert.Equal(2, tokenRequestCount);
        Assert.True(igdbRequestCount >= 3);

        // Stammdaten-Matching prüfen
        var matchedStudio = Assert.Single(details.Studios);
        Assert.Equal(fromSoftware.Id, matchedStudio.MatchedCompanyId);
        Assert.True(matchedStudio.MatchedAsRole);

        var unmatchedPublisher = Assert.Single(details.Publishers);
        Assert.Null(unmatchedPublisher.MatchedCompanyId);
        Assert.Equal("Bandai Namco Entertainment", unmatchedPublisher.Name);

        var matchedPs5 = details.Platforms.Single(p => p.Name == "PlayStation 5");
        Assert.Equal(ps5.Id, matchedPs5.MatchedPlatformId);
    }

    [Fact]
    public async Task CreateUpdateAndDeleteGame_DownloadsCoverBlob_AutoCreatesCompanies_AndServesCoverWithETag()
    {
        var handler = new StubHttpMessageHandler((request, _) =>
        {
            if (request.RequestUri!.ToString() == "https://images.igdb.com/igdb/image/upload/t_cover_big_2x/co4jni.jpg")
            {
                var resp = new HttpResponseMessage(HttpStatusCode.OK)
                {
                    Content = new ByteArrayContent(FakeJpegBytes)
                };
                resp.Content.Headers.ContentType = new MediaTypeHeaderValue("image/jpeg");
                return Task.FromResult(resp);
            }

            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound));
        });

        await using var factory = CreateFactory(igdbConfigured: true, handler);
        using var client = factory.CreateClient();

        // Spiel mit IGDB-Cover & gleichem Studio+Publisher zur Auto-Anlage speichern
        var createResp = await client.PostAsJsonAsync(
            "/api/games",
            new SaveGameDto(
                Title: "Baldur's Gate 3",
                Status: GameStatus.Story,
                StartDate: new DateOnly(2026, 1, 10),
                EndDate: new DateOnly(2026, 2, 15),
                PlatformId: null,
                StudioId: null,
                PublisherId: null,
                ReleaseYear: 2023,
                Genre: "Role-playing (RPG), Strategy",
                CoverImageUrl: "https://images.igdb.com/igdb/image/upload/t_cover_big_2x/co4jni.jpg",
                PlaytimeHours: 110.5m,
                Rating: 10,
                Notes: "Großartig",
                IgdbId: 119171,
                StudioNameToCreate: "Larian Studios",
                PublisherNameToCreate: "Larian Studios"),
            JsonOptions);

        Assert.Equal(HttpStatusCode.Created, createResp.StatusCode);
        var created = await createResp.Content.ReadFromJsonAsync<GameDto>(JsonOptions);
        Assert.NotNull(created);
        Assert.True(created.HasCoverBlob);
        Assert.Equal(119171, created.IgdbId);
        Assert.StartsWith($"/api/games/{created.Id}/cover?v=", created.CoverImageUrl);

        // Nur EIN Unternehmen mit beiden Rollen angelegt
        Assert.NotNull(created.Studio);
        Assert.NotNull(created.Publisher);
        Assert.Equal(created.Studio.Id, created.Publisher.Id);
        Assert.True(created.Studio.IsStudio);
        Assert.True(created.Studio.IsPublisher);

        // Cover-Endpunkt ausliefern + ETag prüfen
        var coverResp = await client.GetAsync(created.CoverImageUrl);
        Assert.Equal(HttpStatusCode.OK, coverResp.StatusCode);
        Assert.Equal("image/jpeg", coverResp.Content.Headers.ContentType?.MediaType);
        var bytes = await coverResp.Content.ReadAsByteArrayAsync();
        Assert.Equal(FakeJpegBytes, bytes);
        var etag = coverResp.Headers.ETag?.ToString();
        Assert.False(string.IsNullOrWhiteSpace(etag));

        // 304 Not Modified bei passendem If-None-Match
        using var conditionalReq = new HttpRequestMessage(HttpMethod.Get, created.CoverImageUrl);
        conditionalReq.Headers.TryAddWithoutValidation("If-None-Match", etag);
        var notModifiedResp = await client.SendAsync(conditionalReq);
        Assert.Equal(HttpStatusCode.NotModified, notModifiedResp.StatusCode);

        // Cover über Update entfernen
        var removeCoverResp = await client.PutAsJsonAsync(
            $"/api/games/{created.Id}",
            new SaveGameDto(
                Title: created.Title,
                Status: created.Status,
                StartDate: created.StartDate,
                EndDate: created.EndDate,
                PlatformId: null,
                StudioId: created.Studio.Id,
                PublisherId: created.Publisher.Id,
                ReleaseYear: created.ReleaseYear,
                Genre: created.Genre,
                CoverImageUrl: null,
                PlaytimeHours: created.PlaytimeHours,
                Rating: created.Rating,
                Notes: created.Notes,
                IgdbId: created.IgdbId,
                RemoveCover: true),
            JsonOptions);
        Assert.Equal(HttpStatusCode.OK, removeCoverResp.StatusCode);
        var afterRemove = await removeCoverResp.Content.ReadFromJsonAsync<GameDto>(JsonOptions);
        Assert.NotNull(afterRemove);
        Assert.False(afterRemove.HasCoverBlob);
        Assert.Null(afterRemove.CoverImageUrl);

        var coverAfterRemove = await client.GetAsync($"/api/games/{created.Id}/cover");
        Assert.Equal(HttpStatusCode.NotFound, coverAfterRemove.StatusCode);

        // Cover erneut speichern und Cascading Delete prüfen
        var reAddResp = await client.PutAsJsonAsync(
            $"/api/games/{created.Id}",
            new SaveGameDto(
                Title: created.Title,
                Status: created.Status,
                StartDate: created.StartDate,
                EndDate: created.EndDate,
                PlatformId: null,
                StudioId: created.Studio.Id,
                PublisherId: created.Publisher.Id,
                ReleaseYear: created.ReleaseYear,
                Genre: created.Genre,
                CoverImageUrl: "https://images.igdb.com/igdb/image/upload/t_cover_big_2x/co4jni.jpg",
                PlaytimeHours: created.PlaytimeHours,
                Rating: created.Rating,
                Notes: created.Notes),
            JsonOptions);
        Assert.Equal(HttpStatusCode.OK, reAddResp.StatusCode);

        var deleteResp = await client.DeleteAsync($"/api/games/{created.Id}");
        Assert.Equal(HttpStatusCode.NoContent, deleteResp.StatusCode);

        await using var db = fixture.CreateDbContext();
        Assert.False(await db.GameCovers.AnyAsync(c => c.GameId == created.Id));
    }

    [Theory]
    [InlineData("http://127.0.0.1/secret.jpg")]
    [InlineData("http://169.254.169.254/latest/meta-data")]
    [InlineData("http://localhost:8080/cover.png")]
    [InlineData("https://example.com/missing.jpg")]
    [InlineData("https://example.com/not-an-image")]
    public async Task CreateGame_RejectsUnsafeOrInvalidManualCoverUrls(string coverUrl)
    {
        var handler = new StubHttpMessageHandler((request, _) =>
        {
            if (request.RequestUri!.ToString() == "https://example.com/not-an-image")
            {
                return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
                {
                    Content = new StringContent("<html>not an image</html>", Encoding.UTF8, "text/html")
                });
            }

            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound));
        });

        await using var factory = CreateFactory(igdbConfigured: false, handler);
        using var client = factory.CreateClient();

        var resp = await client.PostAsJsonAsync(
            "/api/games",
            new SaveGameDto(
                Title: "Test Game",
                Status: GameStatus.Backlog,
                StartDate: null,
                EndDate: null,
                PlatformId: null,
                StudioId: null,
                PublisherId: null,
                ReleaseYear: 2026,
                Genre: "Action",
                CoverImageUrl: coverUrl,
                PlaytimeHours: null,
                Rating: null,
                Notes: null),
            JsonOptions);

        Assert.Equal(HttpStatusCode.BadRequest, resp.StatusCode);
        var problem = await resp.Content.ReadFromJsonAsync<ProblemDetails>(JsonOptions);
        Assert.NotNull(problem);
        Assert.False(string.IsNullOrWhiteSpace(problem.Detail));
    }

    private WebApplicationFactory<Program> CreateFactory(bool igdbConfigured, HttpMessageHandler stubHandler)
    {
        return new WebApplicationFactory<Program>()
            .WithWebHostBuilder(builder =>
            {
                builder.UseEnvironment("Testing");
                builder.ConfigureAppConfiguration((_, config) =>
                {
                    var values = new Dictionary<string, string?>
                    {
                        ["ConnectionStrings:DefaultConnection"] = fixture.ConnectionString,
                        ["Igdb:ClientId"] = igdbConfigured ? "test-client-id" : "",
                        ["Igdb:ClientSecret"] = igdbConfigured ? "test-client-secret" : ""
                    };
                    config.AddInMemoryCollection(values);
                });

                builder.ConfigureServices(services =>
                {
                    services.RemoveAll<IHostAddressResolver>();
                    services.AddSingleton<IHostAddressResolver>(new StubHostAddressResolver());

                    services.AddHttpClient(IgdbTokenService.HttpClientName)
                        .ConfigurePrimaryHttpMessageHandler(() => stubHandler);
                    services.AddHttpClient(IgdbService.HttpClientName)
                        .ConfigurePrimaryHttpMessageHandler(() => stubHandler);
                    services.AddHttpClient(CoverDownloadService.HttpClientName)
                        .ConfigurePrimaryHttpMessageHandler(() => stubHandler);
                });
            });
    }

    private sealed class StubHostAddressResolver : IHostAddressResolver
    {
        public Task<IPAddress[]> GetHostAddressesAsync(string host, CancellationToken ct = default) =>
            Task.FromResult<IPAddress[]>([IPAddress.Parse("93.184.216.34")]);
    }

    private sealed class StubHttpMessageHandler(
        Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> responder) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            responder(request, cancellationToken);
    }
}
