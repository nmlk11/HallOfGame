namespace hallOfGameApi.Entities;

public class Company
{
    public int Id { get; set; }
    public required string Name { get; set; }
    public bool IsStudio { get; set; } = true;
    public bool IsPublisher { get; set; } = true;
    public string? Country { get; set; }

    public ICollection<Game> DevelopedGames { get; set; } = new List<Game>();
    public ICollection<Game> PublishedGames { get; set; } = new List<Game>();
}
