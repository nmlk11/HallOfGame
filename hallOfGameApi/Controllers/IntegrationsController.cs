using hallOfGameApi.Dtos;
using hallOfGameApi.Services;
using Microsoft.AspNetCore.Mvc;

namespace hallOfGameApi.Controllers;

[ApiController]
[Route("api/integrations/igdb")]
public class IntegrationsController(IIgdbService igdbService) : ControllerBase
{
    [HttpGet("status")]
    public ActionResult<IgdbStatusDto> GetStatus() =>
        Ok(new IgdbStatusDto(igdbService.IsConfigured));

    [HttpGet("search")]
    public async Task<ActionResult<IReadOnlyList<IgdbSearchResultDto>>> Search(
        [FromQuery] string query,
        [FromQuery] bool mainGamesOnly = false,
        CancellationToken ct = default)
    {
        var results = await igdbService.SearchGamesAsync(query, mainGamesOnly, ct);
        return Ok(results);
    }

    [HttpGet("games/{igdbId:long}")]
    public async Task<ActionResult<IgdbGameDetailsDto>> GetDetails(long igdbId, CancellationToken ct = default)
    {
        var details = await igdbService.GetGameDetailsAsync(igdbId, ct);
        return Ok(details);
    }
}
