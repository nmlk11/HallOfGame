namespace hallOfGameApi.Dtos;

public record IgdbStatusDto(bool Enabled);

public record IgdbSearchResultDto(
    long IgdbId,
    string Title,
    int? ReleaseYear,
    string? CoverThumbnailUrl,
    string? CategoryLabel,
    IReadOnlyList<string> Platforms,
    IReadOnlyList<string> Genres);

public record IgdbCompanySuggestionDto(
    string Name,
    int? MatchedCompanyId,
    bool MatchedAsRole);

public record IgdbPlatformSuggestionDto(
    string Name,
    string? Abbreviation,
    int? MatchedPlatformId);

public record IgdbGameDetailsDto(
    long IgdbId,
    string Title,
    int? ReleaseYear,
    string? Genre,
    string? CoverImageUrl,
    IReadOnlyList<IgdbCompanySuggestionDto> Studios,
    IReadOnlyList<IgdbCompanySuggestionDto> Publishers,
    IReadOnlyList<IgdbPlatformSuggestionDto> Platforms);
