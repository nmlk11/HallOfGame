using System.ComponentModel.DataAnnotations;
using hallOfGameApi.Entities;

namespace hallOfGameApi.Dtos;

public record GameDto(
    int Id,
    string Title,
    GameStatus Status,
    DateOnly? StartDate,
    DateOnly? EndDate,
    PlatformSummaryDto? Platform,
    CompanySummaryDto? Studio,
    CompanySummaryDto? Publisher,
    int? ReleaseYear,
    string? Genre,
    string? CoverImageUrl,
    decimal? PlaytimeHours,
    int? Rating,
    string? Notes,
    int? HallOfFameRank,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc);

public record SaveGameDto(
    [Required(ErrorMessage = "Der Spieltitel ist erforderlich.")]
    [MaxLength(200)]
    string Title,
    GameStatus Status,
    DateOnly? StartDate,
    DateOnly? EndDate,
    int? PlatformId,
    int? StudioId,
    int? PublisherId,
    int? ReleaseYear,
    [MaxLength(100)]
    string? Genre,
    [MaxLength(1000)]
    string? CoverImageUrl,
    decimal? PlaytimeHours,
    int? Rating,
    [MaxLength(2000)]
    string? Notes);

public record PromoteToTimelineDto(
    GameStatus Status,
    DateOnly? StartDate,
    DateOnly? EndDate,
    int? PlatformId);

public record GameFilterDto(
    string? Scope = null,
    GameStatus? Status = null,
    int? PlatformId = null,
    string? Search = null,
    string? SortOrder = "desc");
