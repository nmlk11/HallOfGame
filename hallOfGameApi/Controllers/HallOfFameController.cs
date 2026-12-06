using hallOfGameApi.Dtos;
using hallOfGameApi.Services;
using Microsoft.AspNetCore.Mvc;

namespace hallOfGameApi.Controllers;

[ApiController]
[Route("api/hall-of-fame")]
public class HallOfFameController(IHallOfFameService hallOfFameService) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<HallOfFameSlotDto>>> GetSlots(CancellationToken ct)
    {
        var slots = await hallOfFameService.GetSlotsAsync(ct);
        return Ok(slots);
    }

    [HttpPut("{rank:int}")]
    public async Task<ActionResult<IReadOnlyList<HallOfFameSlotDto>>> AssignSlot(
        int rank,
        [FromBody] AssignHallOfFameSlotDto dto,
        CancellationToken ct)
    {
        var slots = await hallOfFameService.AssignSlotAsync(rank, dto, ct);
        return Ok(slots);
    }
}
