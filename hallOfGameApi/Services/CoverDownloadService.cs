using System.Net;
using System.Net.Sockets;
using hallOfGameApi.Exceptions;
using hallOfGameApi.Options;
using Microsoft.Extensions.Options;

namespace hallOfGameApi.Services;

public record DownloadedCover(byte[] Data, string ContentType);

public interface ICoverDownloadService
{
    Task<DownloadedCover> DownloadAsync(string imageUrl, CancellationToken ct = default);
}

public interface IHostAddressResolver
{
    Task<IPAddress[]> GetHostAddressesAsync(string host, CancellationToken ct = default);
}

public class DnsHostAddressResolver : IHostAddressResolver
{
    public Task<IPAddress[]> GetHostAddressesAsync(string host, CancellationToken ct = default) =>
        Dns.GetHostAddressesAsync(host, ct);
}

public class CoverDownloadService(
    IHttpClientFactory httpClientFactory,
    IHostAddressResolver hostResolver,
    IOptions<IgdbOptions> options,
    ILogger<CoverDownloadService> logger) : ICoverDownloadService
{
    public const string HttpClientName = "CoverDownload";
    private const int MaxRedirects = 3;

    private static readonly HashSet<string> AllowedContentTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        "image/jpeg",
        "image/jpg",
        "image/png",
        "image/webp",
        "image/gif"
    };

    public async Task<DownloadedCover> DownloadAsync(string imageUrl, CancellationToken ct = default)
    {
        if (!Uri.TryCreate(imageUrl.Trim(), UriKind.Absolute, out var currentUri))
        {
            throw new DomainValidationException("Die angegebene Cover-Bild-URL ist ungültig.");
        }

        var client = httpClientFactory.CreateClient(HttpClientName);
        var maxBytes = Math.Max(64 * 1024, options.Value.MaxCoverBytes);

        for (var redirectCount = 0; redirectCount <= MaxRedirects; redirectCount++)
        {
            await ValidateUriSafetyAsync(currentUri, ct);

            HttpResponseMessage response;
            try
            {
                using var request = new HttpRequestMessage(HttpMethod.Get, currentUri);
                response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, ct);
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested)
            {
                throw;
            }
            catch (Exception ex)
            {
                logger.LogWarning(ex, "Cover-Download von {Host} fehlgeschlagen.", currentUri.Host);
                throw new DomainValidationException(
                    "Das Cover-Bild konnte von der angegebenen URL nicht heruntergeladen werden.");
            }

            using (response)
            {
                if (IsRedirect(response.StatusCode) && response.Headers.Location is not null)
                {
                    if (redirectCount == MaxRedirects)
                    {
                        throw new DomainValidationException("Zu viele Weiterleitungen beim Herunterladen des Cover-Bildes.");
                    }

                    currentUri = response.Headers.Location.IsAbsoluteUri
                        ? response.Headers.Location
                        : new Uri(currentUri, response.Headers.Location);
                    continue;
                }

                if (!response.IsSuccessStatusCode)
                {
                    throw new DomainValidationException(
                        $"Das Cover-Bild konnte nicht geladen werden (HTTP {(int)response.StatusCode}).");
                }

                var rawContentType = response.Content.Headers.ContentType?.MediaType?.Trim();
                if (string.IsNullOrWhiteSpace(rawContentType) || !AllowedContentTypes.Contains(rawContentType))
                {
                    throw new DomainValidationException(
                        "Die angegebene URL liefert kein unterstütztes Bildformat (erlaubt: JPEG, PNG, WebP, GIF).");
                }

                var normalizedContentType = rawContentType.Equals("image/jpg", StringComparison.OrdinalIgnoreCase)
                    ? "image/jpeg"
                    : rawContentType.ToLowerInvariant();

                if (response.Content.Headers.ContentLength.HasValue &&
                    response.Content.Headers.ContentLength.Value > maxBytes)
                {
                    throw new DomainValidationException(
                        $"Das Cover-Bild ist zu groß (maximal {maxBytes / (1024 * 1024)} MB erlaubt).");
                }

                await using var stream = await response.Content.ReadAsStreamAsync(ct);
                using var ms = new MemoryStream();
                var buffer = new byte[81920];
                int read;
                while ((read = await stream.ReadAsync(buffer, ct)) > 0)
                {
                    if (ms.Length + read > maxBytes)
                    {
                        throw new DomainValidationException(
                            $"Das Cover-Bild ist zu groß (maximal {maxBytes / (1024 * 1024)} MB erlaubt).");
                    }

                    ms.Write(buffer, 0, read);
                }

                if (ms.Length == 0)
                {
                    throw new DomainValidationException("Das heruntergeladene Cover-Bild ist leer.");
                }

                return new DownloadedCover(ms.ToArray(), normalizedContentType);
            }
        }

        throw new DomainValidationException("Das Cover-Bild konnte nicht heruntergeladen werden.");
    }

    private async Task ValidateUriSafetyAsync(Uri uri, CancellationToken ct)
    {
        if (uri.Scheme is not ("http" or "https"))
        {
            throw new DomainValidationException("Für Cover-Bilder sind nur http:// und https:// URLs erlaubt.");
        }

        var host = uri.DnsSafeHost;
        if (string.IsNullOrWhiteSpace(host) ||
            host.Equals("localhost", StringComparison.OrdinalIgnoreCase) ||
            host.EndsWith(".localhost", StringComparison.OrdinalIgnoreCase) ||
            host.EndsWith(".local", StringComparison.OrdinalIgnoreCase) ||
            host.EndsWith(".internal", StringComparison.OrdinalIgnoreCase))
        {
            throw new DomainValidationException("Lokale oder interne Adressen sind für den Cover-Download nicht erlaubt.");
        }

        if (IPAddress.TryParse(host, out var directIp))
        {
            if (IsBlockedIpAddress(directIp))
            {
                throw new DomainValidationException("Private oder lokale IP-Adressen sind für den Cover-Download nicht erlaubt.");
            }

            return;
        }

        IPAddress[] addresses;
        try
        {
            addresses = await hostResolver.GetHostAddressesAsync(host, ct);
        }
        catch (Exception)
        {
            throw new DomainValidationException($"Der Host '{host}' für das Cover-Bild konnte nicht aufgelöst werden.");
        }

        if (addresses.Length == 0 || addresses.Any(IsBlockedIpAddress))
        {
            throw new DomainValidationException("Die Zieladresse des Cover-Bildes verweist auf ein nicht erlaubtes internes Netzwerk.");
        }
    }

    private static bool IsRedirect(HttpStatusCode statusCode) =>
        statusCode is HttpStatusCode.MovedPermanently
            or HttpStatusCode.Found
            or HttpStatusCode.SeeOther
            or HttpStatusCode.TemporaryRedirect
            or HttpStatusCode.PermanentRedirect;

    internal static bool IsBlockedIpAddress(IPAddress address)
    {
        if (address.IsIPv4MappedToIPv6)
        {
            address = address.MapToIPv4();
        }

        if (IPAddress.IsLoopback(address) ||
            address.Equals(IPAddress.Any) ||
            address.Equals(IPAddress.IPv6Any) ||
            address.Equals(IPAddress.Broadcast))
        {
            return true;
        }

        if (address.AddressFamily == AddressFamily.InterNetwork)
        {
            var bytes = address.GetAddressBytes();
            return bytes[0] == 0 ||                                         // 0.0.0.0/8
                   bytes[0] == 10 ||                                        // 10.0.0.0/8
                   (bytes[0] == 100 && bytes[1] is >= 64 and <= 127) ||     // 100.64.0.0/10 (CGNAT)
                   bytes[0] == 127 ||                                       // 127.0.0.0/8
                   (bytes[0] == 169 && bytes[1] == 254) ||                  // 169.254.0.0/16 (Link-Local / Cloud Metadata)
                   (bytes[0] == 172 && bytes[1] is >= 16 and <= 31) ||      // 172.16.0.0/12
                   (bytes[0] == 192 && bytes[1] == 168) ||                  // 192.168.0.0/16
                   bytes[0] >= 224;                                         // Multicast / Reserved
        }

        if (address.AddressFamily == AddressFamily.InterNetworkV6)
        {
            if (address.IsIPv6LinkLocal || address.IsIPv6SiteLocal || address.IsIPv6Multicast)
            {
                return true;
            }

            var bytes = address.GetAddressBytes();
            // fc00::/7 Unique Local Addresses
            if ((bytes[0] & 0xFE) == 0xFC)
            {
                return true;
            }
        }

        return false;
    }
}
