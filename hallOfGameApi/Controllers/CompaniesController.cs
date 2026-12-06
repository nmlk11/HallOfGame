using hallOfGameApi.Dtos;
using hallOfGameApi.Services;
using Microsoft.AspNetCore.Mvc;

namespace hallOfGameApi.Controllers;

[ApiController]
[Route("api/companies")]
public class CompaniesController(ICompanyService companyService) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<CompanyDto>>> GetAll(
        [FromQuery] string? role,
        CancellationToken ct)
    {
        var companies = await companyService.GetAllAsync(role, ct);
        return Ok(companies);
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<CompanyDto>> GetById(int id, CancellationToken ct)
    {
        var company = await companyService.GetByIdAsync(id, ct);
        return Ok(company);
    }

    [HttpPost]
    public async Task<ActionResult<CompanyDto>> Create([FromBody] SaveCompanyDto dto, CancellationToken ct)
    {
        var created = await companyService.CreateAsync(dto, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<CompanyDto>> Update(int id, [FromBody] SaveCompanyDto dto, CancellationToken ct)
    {
        var updated = await companyService.UpdateAsync(id, dto, ct);
        return Ok(updated);
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await companyService.DeleteAsync(id, ct);
        return NoContent();
    }
}
