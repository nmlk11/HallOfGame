namespace hallOfGameApi.Options;

public class IgdbOptions
{
    public const string SectionName = "Igdb";

    public string? ClientId { get; set; }
    public string? ClientSecret { get; set; }
    public string TokenUrl { get; set; } = "https://id.twitch.tv/oauth2/token";
    public string ApiBaseUrl { get; set; } = "https://api.igdb.com/v4";
    public string CoverSize { get; set; } = "cover_big_2x";
    public int TimeoutSeconds { get; set; } = 10;
    public int MaxCoverBytes { get; set; } = 5 * 1024 * 1024;

    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(ClientId) && !string.IsNullOrWhiteSpace(ClientSecret);
}
