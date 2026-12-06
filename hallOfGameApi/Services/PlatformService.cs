using hallOfGameApi.Data;
using hallOfGameApi.Dtos;
using hallOfGameApi.Entities;
using hallOfGameApi.Exceptions;
using Microsoft.EntityFrameworkCore;

namespace hallOfGameApi.Services;

public interface IPlatformService
{
    Task<IReadOnlyList<PlatformDto>> GetAllAsync(CancellationToken ct = default);
    Task<PlatformDto> GetByIdAsync(int id, CancellationToken ct = default);
    Task<PlatformDto> CreateAsync(SavePlatformDto dto, CancellationToken ct = default);
    Task<PlatformDto> UpdateAsync(int id, SavePlatformDto dto, CancellationToken ct = default);
    Task DeleteAsync(int id, CancellationToken ct = default);
}

public class PlatformService(AppDbContext db) : IPlatformService
{
    public async Task<IReadOnlyList<PlatformDto>> GetAllAsync(CancellationToken ct = default)
    {
        return await db.Platforms
            .AsNoTracking()
            .OrderBy(p => p.Name)
            .Select(p => new PlatformDto(
                p.Id,
                p.Name,
                p.Manufacturer,
                p.Abbreviation,
                p.Games.Count))
            .ToListAsync(ct);
    }

    public async Task<PlatformDto> GetByIdAsync(int id, CancellationToken ct = default)
    {
        var platform = await db.Platforms
            .AsNoTracking()
            .Where(p => p.Id == id)
            .Select(p => new PlatformDto(
                p.Id,
                p.Name,
                p.Manufacturer,
                p.Abbreviation,
                p.Games.Count))
            .FirstOrDefaultAsync(ct);

        return platform ?? throw new EntityNotFoundException($"Plattform mit ID {id} wurde nicht gefunden.");
    }

    public async Task<PlatformDto> CreateAsync(SavePlatformDto dto, CancellationToken ct = default)
    {
        var name = ValidateName(dto.Name);
        await EnsureUniqueNameAsync(name, excludeId: null, ct);

        var platform = new Platform
        {
            Name = name,
            Manufacturer = GameMappings.NormalizeOptional(dto.Manufacturer),
            Abbreviation = GameMappings.NormalizeOptional(dto.Abbreviation)
        };

        db.Platforms.Add(platform);
        await db.SaveChangesAsync(ct);

        return new PlatformDto(platform.Id, platform.Name, platform.Manufacturer, platform.Abbreviation, 0);
    }

    public async Task<PlatformDto> UpdateAsync(int id, SavePlatformDto dto, CancellationToken ct = default)
    {
        var platform = await db.Platforms.FirstOrDefaultAsync(p => p.Id == id, ct)
            ?? throw new EntityNotFoundException($"Plattform mit ID {id} wurde nicht gefunden.");

        var name = ValidateName(dto.Name);
        await EnsureUniqueNameAsync(name, excludeId: id, ct);

        platform.Name = name;
        platform.Manufacturer = GameMappings.NormalizeOptional(dto.Manufacturer);
        platform.Abbreviation = GameMappings.NormalizeOptional(dto.Abbreviation);

        await db.SaveChangesAsync(ct);

        var gameCount = await db.Games.CountAsync(g => g.PlatformId == id, ct);
        return new PlatformDto(platform.Id, platform.Name, platform.Manufacturer, platform.Abbreviation, gameCount);
    }

    public async Task DeleteAsync(int id, CancellationToken ct = default)
    {
        var platform = await db.Platforms.FirstOrDefaultAsync(p => p.Id == id, ct)
            ?? throw new EntityNotFoundException($"Plattform mit ID {id} wurde nicht gefunden.");

        var gameCount = await db.Games.CountAsync(g => g.PlatformId == id, ct);
        if (gameCount > 0)
        {
            throw new DomainConflictException(
                $"Die Plattform '{platform.Name}' ist noch {gameCount} Spiel(en) zugeordnet und kann daher nicht gelöscht werden.");
        }

        db.Platforms.Remove(platform);
        await db.SaveChangesAsync(ct);
    }

    private static string ValidateName(string? rawName)
    {
        var trimmed = rawName?.Trim();
        if (string.IsNullOrWhiteSpace(trimmed))
        {
            throw new DomainValidationException("Der Plattformname darf nicht leer sein.");
        }

        if (trimmed.Length > 100)
        {
            throw new DomainValidationException("Der Plattformname darf maximal 100 Zeichen lang sein.");
        }

        return trimmed;
    }

    private async Task EnsureUniqueNameAsync(string name, int? excludeId, CancellationToken ct)
    {
        var normalized = name.ToLowerInvariant();
        var exists = await db.Platforms.AnyAsync(
            p => (!excludeId.HasValue || p.Id != excludeId.Value) && p.Name.ToLower() == normalized,
            ct);

        if (exists)
        {
            throw new DomainConflictException($"Eine Plattform mit dem Namen '{name}' existiert bereits.");
        }
    }
}
