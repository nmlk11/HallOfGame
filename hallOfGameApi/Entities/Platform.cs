namespace hallOfGameApi.Entities;

public class Platform
{
    public int Id { get; set; }
    public required string Name { get; set; }
    public string? Manufacturer { get; set; }
    public string? Abbreviation { get; set; }

    public ICollection<Game> Games { get; set; } = new List<Game>();
}
