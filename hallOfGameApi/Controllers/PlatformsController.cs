using hallOfGameApi.Dtos;
using hallOfGameApi.Services;
using Microsoft.AspNetCore.Mvc;

namespace hallOfGameApi.Controllers;

[ApiController]
[Route("api/platforms")]
public class PlatformsController(IPlatformService platformService) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<PlatformDto>>> GetAll(CancellationToken ct)
    {
        var platforms = await platformService.GetAllAsync(ct);
        return Ok(platforms);
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<PlatformDto>> GetById(int id, CancellationToken ct)
    {
        var platform = await platformService.GetByIdAsync(id, ct);
        return Ok(platform);
    }

    [HttpPost]
    public async Task<ActionResult<PlatformDto>> Create([FromBody] SavePlatformDto dto, CancellationToken ct)
    {
        var created = await platformService.CreateAsync(dto, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<PlatformDto>> Update(int id, [FromBody] SavePlatformDto dto, CancellationToken ct)
    {
        var updated = await platformService.UpdateAsync(id, dto, ct);
        return Ok(updated);
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await platformService.DeleteAsync(id, ct);
        return NoContent();
    }
}
