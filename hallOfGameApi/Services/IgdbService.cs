using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using hallOfGameApi.Data;
using hallOfGameApi.Dtos;
using hallOfGameApi.Exceptions;
using hallOfGameApi.Options;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace hallOfGameApi.Services;

public interface IIgdbService
{
    bool IsConfigured { get; }
    Task<IReadOnlyList<IgdbSearchResultDto>> SearchGamesAsync(string query, bool mainGamesOnly = false, CancellationToken ct = default);
    Task<IgdbGameDetailsDto> GetGameDetailsAsync(long igdbId, CancellationToken ct = default);
}

public class IgdbService(
    IHttpClientFactory httpClientFactory,
    IIgdbTokenService tokenService,
    AppDbContext db,
    IOptions<IgdbOptions> options,
    ILogger<IgdbService> logger) : IIgdbService
{
    public const string HttpClientName = "IgdbApi";

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        PropertyNameCaseInsensitive = true
    };

    public bool IsConfigured => tokenService.IsConfigured;

    public async Task<IReadOnlyList<IgdbSearchResultDto>> SearchGamesAsync(
        string query,
        bool mainGamesOnly = false,
        CancellationToken ct = default)
    {
        EnsureConfigured();

        var trimmed = query?.Trim() ?? string.Empty;
        if (trimmed.Length < 2)
        {
            throw new DomainValidationException("Bitte gib mindestens 2 Zeichen für die IGDB-Suche ein.");
        }

        var escaped = EscapeApicalypseString(trimmed);
        var whereClause = mainGamesOnly
            ? "where category = null | category = (0, 8, 9, 10, 11);"
            : string.Empty;

        var body = $"""
            search "{escaped}";
            fields id, name, first_release_date, category, cover.image_id, platforms.name, genres.name;
            {whereClause}
            limit 12;
            """;

        var games = await QueryGamesAsync(body, ct);

        return games
            .Where(g => g.Id > 0 && !string.IsNullOrWhiteSpace(g.Name))
            .Select(g => new IgdbSearchResultDto(
                IgdbId: g.Id,
                Title: g.Name!.Trim(),
                ReleaseYear: ToReleaseYear(g.FirstReleaseDate),
                CoverThumbnailUrl: BuildCoverUrl(g.Cover?.ImageId, "cover_small"),
                CategoryLabel: MapCategoryLabel(g.Category),
                Platforms: g.Platforms?
                    .Select(p => p.Name?.Trim())
                    .Where(n => !string.IsNullOrWhiteSpace(n))
                    .Cast<string>()
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .ToList() ?? [],
                Genres: g.Genres?
                    .Select(gr => gr.Name?.Trim())
                    .Where(n => !string.IsNullOrWhiteSpace(n))
                    .Cast<string>()
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .ToList() ?? []))
            .ToList();
    }

    public async Task<IgdbGameDetailsDto> GetGameDetailsAsync(long igdbId, CancellationToken ct = default)
    {
        EnsureConfigured();

        if (igdbId <= 0)
        {
            throw new DomainValidationException("Ungültige IGDB-Spiel-ID.");
        }

        var body = $"""
            where id = {igdbId};
            fields id, name, first_release_date, cover.image_id, genres.name, platforms.name, platforms.abbreviation, involved_companies.developer, involved_companies.publisher, involved_companies.company.name;
            limit 1;
            """;

        var games = await QueryGamesAsync(body, ct);
        var game = games.FirstOrDefault()
            ?? throw new EntityNotFoundException($"Spiel mit IGDB-ID {igdbId} wurde bei IGDB nicht gefunden.");

        var existingCompanies = await db.Companies
            .AsNoTracking()
            .ToListAsync(ct);

        var existingPlatforms = await db.Platforms
            .AsNoTracking()
            .ToListAsync(ct);

        var companyByName = existingCompanies
            .ToDictionary(c => c.Name.Trim(), StringComparer.OrdinalIgnoreCase);

        var platformByName = existingPlatforms
            .ToDictionary(p => p.Name.Trim(), StringComparer.OrdinalIgnoreCase);

        var platformByAbbrev = existingPlatforms
            .Where(p => !string.IsNullOrWhiteSpace(p.Abbreviation))
            .GroupBy(p => p.Abbreviation!.Trim(), StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);

        var studios = (game.InvolvedCompanies ?? [])
            .Where(ic => ic.Developer && !string.IsNullOrWhiteSpace(ic.Company?.Name))
            .Select(ic => ic.Company!.Name!.Trim())
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .Select(name =>
            {
                companyByName.TryGetValue(name, out var matched);
                return new IgdbCompanySuggestionDto(
                    Name: name,
                    MatchedCompanyId: matched?.Id,
                    MatchedAsRole: matched?.IsStudio == true);
            })
            .ToList();

        var publishers = (game.InvolvedCompanies ?? [])
            .Where(ic => ic.Publisher && !string.IsNullOrWhiteSpace(ic.Company?.Name))
            .Select(ic => ic.Company!.Name!.Trim())
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .Select(name =>
            {
                companyByName.TryGetValue(name, out var matched);
                return new IgdbCompanySuggestionDto(
                    Name: name,
                    MatchedCompanyId: matched?.Id,
                    MatchedAsRole: matched?.IsPublisher == true);
            })
            .ToList();

        var platforms = (game.Platforms ?? [])
            .Where(p => !string.IsNullOrWhiteSpace(p.Name))
            .GroupBy(p => p.Name!.Trim(), StringComparer.OrdinalIgnoreCase)
            .Select(g => g.First())
            .Select(p =>
            {
                var name = p.Name!.Trim();
                var abbrev = string.IsNullOrWhiteSpace(p.Abbreviation) ? null : p.Abbreviation.Trim();
                if (!platformByName.TryGetValue(name, out var matched) && abbrev is not null)
                {
                    platformByAbbrev.TryGetValue(abbrev, out matched);
                }

                return new IgdbPlatformSuggestionDto(
                    Name: name,
                    Abbreviation: abbrev,
                    MatchedPlatformId: matched?.Id);
            })
            .ToList();

        var genreNames = (game.Genres ?? [])
            .Select(gr => gr.Name?.Trim())
            .Where(n => !string.IsNullOrWhiteSpace(n))
            .Cast<string>()
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        var combinedGenre = FormatGenres(genreNames, maxLength: 100);
        var coverSize = string.IsNullOrWhiteSpace(options.Value.CoverSize)
            ? "cover_big_2x"
            : options.Value.CoverSize.Trim();

        return new IgdbGameDetailsDto(
            IgdbId: game.Id,
            Title: game.Name?.Trim() ?? string.Empty,
            ReleaseYear: ToReleaseYear(game.FirstReleaseDate),
            Genre: combinedGenre,
            CoverImageUrl: BuildCoverUrl(game.Cover?.ImageId, coverSize),
            Studios: studios,
            Publishers: publishers,
            Platforms: platforms);
    }

    private async Task<List<IgdbGameRecord>> QueryGamesAsync(string apicalypseBody, CancellationToken ct)
    {
        var response = await SendIgdbRequestAsync(apicalypseBody, forceRefreshToken: false, ct);

        if (response.StatusCode == HttpStatusCode.Unauthorized)
        {
            response.Dispose();
            logger.LogInformation("IGDB lieferte 401 Unauthorized – erneuere OAuth2-Token und wiederhole Anfrage.");
            response = await SendIgdbRequestAsync(apicalypseBody, forceRefreshToken: true, ct);
        }

        using (response)
        {
            if (response.StatusCode == HttpStatusCode.TooManyRequests)
            {
                throw new ExternalIntegrationException(
                    "IGDB-Anfragelimit kurzzeitig erreicht. Bitte versuche es in ein paar Sekunden erneut.",
                    StatusCodes.Status429TooManyRequests);
            }

            if (!response.IsSuccessStatusCode)
            {
                logger.LogWarning("IGDB API lieferte HTTP {StatusCode}.", (int)response.StatusCode);
                throw new ExternalIntegrationException(
                    $"IGDB-Abfrage fehlgeschlagen (HTTP {(int)response.StatusCode}).",
                    StatusCodes.Status502BadGateway);
            }

            await using var stream = await response.Content.ReadAsStreamAsync(ct);
            var parsed = await JsonSerializer.DeserializeAsync<List<IgdbGameRecord>>(stream, JsonOptions, ct);
            return parsed ?? [];
        }
    }

    private async Task<HttpResponseMessage> SendIgdbRequestAsync(
        string apicalypseBody,
        bool forceRefreshToken,
        CancellationToken ct)
    {
        var token = await tokenService.GetAccessTokenAsync(forceRefreshToken, ct);
        var cfg = options.Value;
        var baseUrl = cfg.ApiBaseUrl.TrimEnd('/');

        var client = httpClientFactory.CreateClient(HttpClientName);

        using var request = new HttpRequestMessage(HttpMethod.Post, $"{baseUrl}/games");
        request.Headers.Add("Client-ID", cfg.ClientId!.Trim());
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
        request.Content = new StringContent(apicalypseBody, Encoding.UTF8, "text/plain");

        try
        {
            return await client.SendAsync(request, ct);
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Verbindung zur IGDB API fehlgeschlagen.");
            throw new ExternalIntegrationException(
                "Die IGDB API ist aktuell nicht erreichbar.",
                StatusCodes.Status502BadGateway);
        }
    }

    private void EnsureConfigured()
    {
        if (!IsConfigured)
        {
            throw new ExternalIntegrationException(
                "Die IGDB-Integration ist nicht konfiguriert.",
                StatusCodes.Status503ServiceUnavailable);
        }
    }

    private static string EscapeApicalypseString(string input) =>
        input
            .Replace("\\", "\\\\")
            .Replace("\"", "\\\"")
            .Replace("\r", " ")
            .Replace("\n", " ");

    private static int? ToReleaseYear(long? unixTimestamp)
    {
        if (!unixTimestamp.HasValue)
        {
            return null;
        }

        try
        {
            var year = DateTimeOffset.FromUnixTimeSeconds(unixTimestamp.Value).UtcDateTime.Year;
            return year is >= 1950 and <= 2100 ? year : null;
        }
        catch (ArgumentOutOfRangeException)
        {
            return null;
        }
    }

    private static string? BuildCoverUrl(string? imageId, string size)
    {
        if (string.IsNullOrWhiteSpace(imageId))
        {
            return null;
        }

        return $"https://images.igdb.com/igdb/image/upload/t_{size}/{imageId.Trim()}.jpg";
    }

    private static string? FormatGenres(IReadOnlyList<string> genres, int maxLength)
    {
        if (genres.Count == 0)
        {
            return null;
        }

        var builder = new StringBuilder();
        foreach (var genre in genres)
        {
            if (builder.Length == 0)
            {
                if (genre.Length > maxLength)
                {
                    return genre[..maxLength].TrimEnd();
                }

                builder.Append(genre);
            }
            else if (builder.Length + 2 + genre.Length <= maxLength)
            {
                builder.Append(", ").Append(genre);
            }
            else
            {
                break;
            }
        }

        return builder.Length == 0 ? null : builder.ToString();
    }

    private static string? MapCategoryLabel(int? category) => category switch
    {
        0 => null,
        1 => "DLC",
        2 => "Erweiterung",
        3 => "Bundle",
        4 => "Standalone-DLC",
        5 => "Mod",
        6 => "Episode",
        7 => "Season",
        8 => "Remake",
        9 => "Remaster",
        10 => "Erweiterte Edition",
        11 => "Port",
        12 => "Fork",
        13 => "Pack",
        14 => "Update",
        _ => null
    };

    private sealed class IgdbGameRecord
    {
        [JsonPropertyName("id")]
        public long Id { get; set; }

        [JsonPropertyName("name")]
        public string? Name { get; set; }

        [JsonPropertyName("first_release_date")]
        public long? FirstReleaseDate { get; set; }

        [JsonPropertyName("category")]
        public int? Category { get; set; }

        [JsonPropertyName("cover")]
        public IgdbCoverRecord? Cover { get; set; }

        [JsonPropertyName("genres")]
        public List<IgdbNamedRecord>? Genres { get; set; }

        [JsonPropertyName("platforms")]
        public List<IgdbPlatformRecord>? Platforms { get; set; }

        [JsonPropertyName("involved_companies")]
        public List<IgdbInvolvedCompanyRecord>? InvolvedCompanies { get; set; }
    }

    private sealed class IgdbCoverRecord
    {
        [JsonPropertyName("image_id")]
        public string? ImageId { get; set; }
    }

    private sealed class IgdbNamedRecord
    {
        [JsonPropertyName("name")]
        public string? Name { get; set; }
    }

    private sealed class IgdbPlatformRecord
    {
        [JsonPropertyName("name")]
        public string? Name { get; set; }

        [JsonPropertyName("abbreviation")]
        public string? Abbreviation { get; set; }
    }

    private sealed class IgdbInvolvedCompanyRecord
    {
        [JsonPropertyName("developer")]
        public bool Developer { get; set; }

        [JsonPropertyName("publisher")]
        public bool Publisher { get; set; }

        [JsonPropertyName("company")]
        public IgdbNamedRecord? Company { get; set; }
    }
}
