namespace hallOfGameApi.Entities;

public class GameCover
{
    public int GameId { get; set; }
    public Game Game { get; set; } = null!;

    public required byte[] Data { get; set; }
    public required string ContentType { get; set; }
    public DateTime UpdatedAtUtc { get; set; }
}
