using hallOfGameApi.Data;
using hallOfGameApi.Dtos;
using hallOfGameApi.Entities;
using hallOfGameApi.Exceptions;
using Microsoft.EntityFrameworkCore;

namespace hallOfGameApi.Services;

public interface ICompanyService
{
    Task<IReadOnlyList<CompanyDto>> GetAllAsync(string? role = null, CancellationToken ct = default);
    Task<CompanyDto> GetByIdAsync(int id, CancellationToken ct = default);
    Task<CompanyDto> CreateAsync(SaveCompanyDto dto, CancellationToken ct = default);
    Task<CompanyDto> UpdateAsync(int id, SaveCompanyDto dto, CancellationToken ct = default);
    Task DeleteAsync(int id, CancellationToken ct = default);
}

public class CompanyService(AppDbContext db) : ICompanyService
{
    public async Task<IReadOnlyList<CompanyDto>> GetAllAsync(string? role = null, CancellationToken ct = default)
    {
        IQueryable<Company> query = db.Companies.AsNoTracking();

        query = role?.Trim().ToLowerInvariant() switch
        {
            "studio" => query.Where(c => c.IsStudio),
            "publisher" => query.Where(c => c.IsPublisher),
            _ => query
        };

        return await query
            .OrderBy(c => c.Name)
            .Select(c => new CompanyDto(
                c.Id,
                c.Name,
                c.IsStudio,
                c.IsPublisher,
                c.Country,
                db.Games.Count(g => g.StudioId == c.Id || g.PublisherId == c.Id)))
            .ToListAsync(ct);
    }

    public async Task<CompanyDto> GetByIdAsync(int id, CancellationToken ct = default)
    {
        var company = await db.Companies
            .AsNoTracking()
            .Where(c => c.Id == id)
            .Select(c => new CompanyDto(
                c.Id,
                c.Name,
                c.IsStudio,
                c.IsPublisher,
                c.Country,
                db.Games.Count(g => g.StudioId == c.Id || g.PublisherId == c.Id)))
            .FirstOrDefaultAsync(ct);

        return company ?? throw new EntityNotFoundException($"Unternehmen mit ID {id} wurde nicht gefunden.");
    }

    public async Task<CompanyDto> CreateAsync(SaveCompanyDto dto, CancellationToken ct = default)
    {
        var name = ValidateCompany(dto);
        await EnsureUniqueNameAsync(name, excludeId: null, ct);

        var company = new Company
        {
            Name = name,
            IsStudio = dto.IsStudio,
            IsPublisher = dto.IsPublisher,
            Country = GameMappings.NormalizeOptional(dto.Country)
        };

        db.Companies.Add(company);
        await db.SaveChangesAsync(ct);

        return new CompanyDto(company.Id, company.Name, company.IsStudio, company.IsPublisher, company.Country, 0);
    }

    public async Task<CompanyDto> UpdateAsync(int id, SaveCompanyDto dto, CancellationToken ct = default)
    {
        var company = await db.Companies.FirstOrDefaultAsync(c => c.Id == id, ct)
            ?? throw new EntityNotFoundException($"Unternehmen mit ID {id} wurde nicht gefunden.");

        var name = ValidateCompany(dto);
        await EnsureUniqueNameAsync(name, excludeId: id, ct);

        if (!dto.IsStudio && await db.Games.AnyAsync(g => g.StudioId == id, ct))
        {
            throw new DomainConflictException(
                $"'{company.Name}' ist noch bei Spielen als Entwicklerstudio hinterlegt und muss daher als Studio aktiv bleiben.");
        }

        if (!dto.IsPublisher && await db.Games.AnyAsync(g => g.PublisherId == id, ct))
        {
            throw new DomainConflictException(
                $"'{company.Name}' ist noch bei Spielen als Publisher hinterlegt und muss daher als Publisher aktiv bleiben.");
        }

        company.Name = name;
        company.IsStudio = dto.IsStudio;
        company.IsPublisher = dto.IsPublisher;
        company.Country = GameMappings.NormalizeOptional(dto.Country);

        await db.SaveChangesAsync(ct);

        var gameCount = await db.Games.CountAsync(g => g.StudioId == id || g.PublisherId == id, ct);
        return new CompanyDto(company.Id, company.Name, company.IsStudio, company.IsPublisher, company.Country, gameCount);
    }

    public async Task DeleteAsync(int id, CancellationToken ct = default)
    {
        var company = await db.Companies.FirstOrDefaultAsync(c => c.Id == id, ct)
            ?? throw new EntityNotFoundException($"Unternehmen mit ID {id} wurde nicht gefunden.");

        var gameCount = await db.Games.CountAsync(g => g.StudioId == id || g.PublisherId == id, ct);
        if (gameCount > 0)
        {
            throw new DomainConflictException(
                $"Das Unternehmen '{company.Name}' ist noch {gameCount} Spiel(en) zugeordnet und kann daher nicht gelöscht werden.");
        }

        db.Companies.Remove(company);
        await db.SaveChangesAsync(ct);
    }

    private static string ValidateCompany(SaveCompanyDto dto)
    {
        var trimmed = dto.Name?.Trim();
        if (string.IsNullOrWhiteSpace(trimmed))
        {
            throw new DomainValidationException("Der Firmenname darf nicht leer sein.");
        }

        if (trimmed.Length > 150)
        {
            throw new DomainValidationException("Der Firmenname darf maximal 150 Zeichen lang sein.");
        }

        if (!dto.IsStudio && !dto.IsPublisher)
        {
            throw new DomainValidationException("Ein Unternehmen muss mindestens als Studio oder als Publisher markiert sein.");
        }

        return trimmed;
    }

    private async Task EnsureUniqueNameAsync(string name, int? excludeId, CancellationToken ct)
    {
        var normalized = name.ToLowerInvariant();
        var exists = await db.Companies.AnyAsync(
            c => (!excludeId.HasValue || c.Id != excludeId.Value) && c.Name.ToLower() == normalized,
            ct);

        if (exists)
        {
            throw new DomainConflictException($"Ein Unternehmen mit dem Namen '{name}' existiert bereits.");
        }
    }
}
