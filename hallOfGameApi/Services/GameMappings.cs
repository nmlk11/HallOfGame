using hallOfGameApi.Dtos;
using hallOfGameApi.Entities;

namespace hallOfGameApi.Services;

public static class GameMappings
{
    public static GameDto ToDto(this Game game) => new(
        game.Id,
        game.Title,
        game.Status,
        game.StartDate,
        game.EndDate,
        game.Platform is null
            ? null
            : new PlatformSummaryDto(
                game.Platform.Id,
                game.Platform.Name,
                game.Platform.Manufacturer,
                game.Platform.Abbreviation),
        game.Studio is null
            ? null
            : new CompanySummaryDto(
                game.Studio.Id,
                game.Studio.Name,
                game.Studio.IsStudio,
                game.Studio.IsPublisher,
                game.Studio.Country),
        game.Publisher is null
            ? null
            : new CompanySummaryDto(
                game.Publisher.Id,
                game.Publisher.Name,
                game.Publisher.IsStudio,
                game.Publisher.IsPublisher,
                game.Publisher.Country),
        game.ReleaseYear,
        game.Genre,
        game.CoverImageUrl,
        game.PlaytimeHours,
        game.Rating,
        game.Notes,
        game.HallOfFameRank,
        game.CreatedAtUtc,
        game.UpdatedAtUtc);

    public static string? NormalizeOptional(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
