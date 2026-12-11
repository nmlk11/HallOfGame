using System.Text.Json;
using System.Text.Json.Serialization;
using hallOfGameApi.Exceptions;
using hallOfGameApi.Options;
using Microsoft.Extensions.Options;

namespace hallOfGameApi.Services;

public interface IIgdbTokenService
{
    bool IsConfigured { get; }
    Task<string> GetAccessTokenAsync(bool forceRefresh = false, CancellationToken ct = default);
}

public class IgdbTokenService(
    IHttpClientFactory httpClientFactory,
    IOptions<IgdbOptions> options,
    ILogger<IgdbTokenService> logger) : IIgdbTokenService, IDisposable
{
    public const string HttpClientName = "IgdbAuth";

    private static readonly TimeSpan RefreshBuffer = TimeSpan.FromMinutes(5);
    private readonly SemaphoreSlim _semaphore = new(1, 1);

    private string? _cachedToken;
    private DateTimeOffset _expiresAtUtc = DateTimeOffset.MinValue;

    public bool IsConfigured => options.Value.IsConfigured;

    public async Task<string> GetAccessTokenAsync(bool forceRefresh = false, CancellationToken ct = default)
    {
        var cfg = options.Value;
        if (!cfg.IsConfigured)
        {
            throw new ExternalIntegrationException(
                "Die IGDB-Integration ist nicht konfiguriert (Igdb:ClientId und Igdb:ClientSecret fehlen).",
                StatusCodes.Status503ServiceUnavailable);
        }

        if (!forceRefresh && HasValidCachedToken())
        {
            return _cachedToken!;
        }

        await _semaphore.WaitAsync(ct);
        try
        {
            if (!forceRefresh && HasValidCachedToken())
            {
                return _cachedToken!;
            }

            var client = httpClientFactory.CreateClient(HttpClientName);

            using var formContent = new FormUrlEncodedContent(new Dictionary<string, string>
            {
                ["client_id"] = cfg.ClientId!.Trim(),
                ["client_secret"] = cfg.ClientSecret!.Trim(),
                ["grant_type"] = "client_credentials"
            });

            HttpResponseMessage response;
            try
            {
                response = await client.PostAsync(cfg.TokenUrl, formContent, ct);
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested)
            {
                throw;
            }
            catch (Exception ex)
            {
                logger.LogWarning(ex, "Twitch OAuth2 Token-Abruf fehlgeschlagen.");
                throw new ExternalIntegrationException(
                    "Verbindung zum Twitch OAuth2-Server für IGDB fehlgeschlagen.",
                    StatusCodes.Status502BadGateway);
            }

            using (response)
            {
                if (!response.IsSuccessStatusCode)
                {
                    logger.LogWarning("Twitch OAuth2 lieferte HTTP {StatusCode}.", (int)response.StatusCode);
                    throw new ExternalIntegrationException(
                        "IGDB-Authentifizierung über Twitch OAuth2 fehlgeschlagen. Bitte ClientId und ClientSecret prüfen.",
                        StatusCodes.Status502BadGateway);
                }

                await using var stream = await response.Content.ReadAsStreamAsync(ct);
                var tokenResponse = await JsonSerializer.DeserializeAsync<TwitchTokenResponse>(stream, cancellationToken: ct);

                if (tokenResponse is null || string.IsNullOrWhiteSpace(tokenResponse.AccessToken))
                {
                    throw new ExternalIntegrationException(
                        "Ungültige Antwort vom Twitch OAuth2-Server (kein Access-Token erhalten).",
                        StatusCodes.Status502BadGateway);
                }

                var expiresInSeconds = Math.Max(60, tokenResponse.ExpiresIn);
                _cachedToken = tokenResponse.AccessToken;
                _expiresAtUtc = DateTimeOffset.UtcNow.AddSeconds(expiresInSeconds);

                return _cachedToken;
            }
        }
        finally
        {
            _semaphore.Release();
        }
    }

    private bool HasValidCachedToken() =>
        !string.IsNullOrWhiteSpace(_cachedToken) &&
        DateTimeOffset.UtcNow.Add(RefreshBuffer) < _expiresAtUtc;

    public void Dispose()
    {
        _semaphore.Dispose();
    }

    private sealed class TwitchTokenResponse
    {
        [JsonPropertyName("access_token")]
        public string? AccessToken { get; set; }

        [JsonPropertyName("expires_in")]
        public int ExpiresIn { get; set; }
    }
}
