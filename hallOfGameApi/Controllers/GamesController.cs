using hallOfGameApi.Dtos;
using hallOfGameApi.Services;
using Microsoft.AspNetCore.Mvc;

namespace hallOfGameApi.Controllers;

[ApiController]
[Route("api/games")]
public class GamesController(IGameService gameService) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<GameDto>>> GetAll(
        [FromQuery] GameFilterDto filter,
        CancellationToken ct)
    {
        var games = await gameService.GetGamesAsync(filter, ct);
        return Ok(games);
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<GameDto>> GetById(int id, CancellationToken ct)
    {
        var game = await gameService.GetByIdAsync(id, ct);
        return Ok(game);
    }

    [HttpGet("{id:int}/cover")]
    public async Task<IActionResult> GetCover(int id, CancellationToken ct)
    {
        var cover = await gameService.GetCoverAsync(id, ct);
        var etag = $"\"cover-{id}-{cover.UpdatedAtUtc.Ticks}\"";

        Response.Headers.ETag = etag;
        Response.Headers.CacheControl = "public, max-age=86400";

        if (string.Equals(Request.Headers.IfNoneMatch.ToString(), etag, StringComparison.Ordinal))
        {
            return StatusCode(StatusCodes.Status304NotModified);
        }

        return File(cover.Data, cover.ContentType);
    }

    [HttpPost]
    public async Task<ActionResult<GameDto>> Create([FromBody] SaveGameDto dto, CancellationToken ct)
    {
        var created = await gameService.CreateAsync(dto, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<GameDto>> Update(int id, [FromBody] SaveGameDto dto, CancellationToken ct)
    {
        var updated = await gameService.UpdateAsync(id, dto, ct);
        return Ok(updated);
    }

    [HttpPatch("{id:int}/promote")]
    public async Task<ActionResult<GameDto>> PromoteToTimeline(
        int id,
        [FromBody] PromoteToTimelineDto dto,
        CancellationToken ct)
    {
        var promoted = await gameService.PromoteToTimelineAsync(id, dto, ct);
        return Ok(promoted);
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await gameService.DeleteAsync(id, ct);
        return NoContent();
    }
}
