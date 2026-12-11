namespace hallOfGameApi.Entities;

public class Game
{
    public int Id { get; set; }
    public required string Title { get; set; }
    public GameStatus Status { get; set; } = GameStatus.Backlog;

    public DateOnly? StartDate { get; set; }
    public DateOnly? EndDate { get; set; }

    public int? PlatformId { get; set; }
    public Platform? Platform { get; set; }

    public int? StudioId { get; set; }
    public Company? Studio { get; set; }

    public int? PublisherId { get; set; }
    public Company? Publisher { get; set; }

    public int? ReleaseYear { get; set; }
    public string? Genre { get; set; }
    public string? CoverImageUrl { get; set; }
    public DateTime? CoverUpdatedAtUtc { get; set; }
    public GameCover? Cover { get; set; }
    public long? IgdbId { get; set; }
    public decimal? PlaytimeHours { get; set; }
    public int? Rating { get; set; }
    public string? Notes { get; set; }
    public int? HallOfFameRank { get; set; }

    public DateTime CreatedAtUtc { get; set; }
    public DateTime UpdatedAtUtc { get; set; }
}
