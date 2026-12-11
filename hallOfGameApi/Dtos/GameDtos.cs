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
    DateTime UpdatedAtUtc,
    long? IgdbId = null,
    bool HasCoverBlob = false);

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
    string? Notes,
    long? IgdbId = null,
    [MaxLength(150)]
    string? StudioNameToCreate = null,
    [MaxLength(150)]
    string? PublisherNameToCreate = null,
    bool RemoveCover = false);

public record GameCoverDto(
    byte[] Data,
    string ContentType,
    DateTime UpdatedAtUtc);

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
