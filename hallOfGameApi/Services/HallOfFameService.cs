using hallOfGameApi.Data;
using hallOfGameApi.Dtos;
using hallOfGameApi.Entities;
using hallOfGameApi.Exceptions;
using Microsoft.EntityFrameworkCore;

namespace hallOfGameApi.Services;

public interface IHallOfFameService
{
    Task<IReadOnlyList<HallOfFameSlotDto>> GetSlotsAsync(CancellationToken ct = default);
    Task<IReadOnlyList<HallOfFameSlotDto>> AssignSlotAsync(int rank, AssignHallOfFameSlotDto dto, CancellationToken ct = default);
}

public class HallOfFameService(AppDbContext db) : IHallOfFameService
{
    private static readonly int[] ValidRanks = [1, 2, 3];

    public async Task<IReadOnlyList<HallOfFameSlotDto>> GetSlotsAsync(CancellationToken ct = default)
    {
        var rankedGames = await db.Games
            .AsNoTracking()
            .Include(g => g.Platform)
            .Include(g => g.Studio)
            .Include(g => g.Publisher)
            .Where(g => g.HallOfFameRank != null)
            .ToListAsync(ct);

        var byRank = rankedGames
            .Where(g => g.HallOfFameRank.HasValue)
            .ToDictionary(g => g.HallOfFameRank!.Value, g => g.ToDto());

        return ValidRanks
            .Select(r => new HallOfFameSlotDto(r, byRank.GetValueOrDefault(r)))
            .ToList();
    }

    public async Task<IReadOnlyList<HallOfFameSlotDto>> AssignSlotAsync(
        int rank,
        AssignHallOfFameSlotDto dto,
        CancellationToken ct = default)
    {
        if (rank is < 1 or > 3)
        {
            throw new DomainValidationException("Der Hall-of-Fame-Platz muss 1, 2 oder 3 sein.");
        }

        await using var transaction = await db.Database.BeginTransactionAsync(ct);

        var currentHolder = await db.Games.FirstOrDefaultAsync(g => g.HallOfFameRank == rank, ct);

        if (dto.GameId is null)
        {
            if (currentHolder is not null)
            {
                currentHolder.HallOfFameRank = null;
                currentHolder.UpdatedAtUtc = DateTime.UtcNow;
                await db.SaveChangesAsync(ct);
            }

            await transaction.CommitAsync(ct);
            return await GetSlotsAsync(ct);
        }

        var targetGame = await db.Games.FirstOrDefaultAsync(g => g.Id == dto.GameId.Value, ct)
            ?? throw new EntityNotFoundException($"Spiel mit ID {dto.GameId.Value} wurde nicht gefunden.");

        if (targetGame.Status < GameStatus.Running)
        {
            throw new DomainValidationException(
                "Nur Spiele aus der Timeline (mindestens Status 'Laufend') können in die Hall of Fame aufgenommen werden.");
        }

        if (currentHolder?.Id == targetGame.Id)
        {
            await transaction.CommitAsync(ct);
            return await GetSlotsAsync(ct);
        }

        var now = DateTime.UtcNow;

        if (currentHolder is not null)
        {
            currentHolder.HallOfFameRank = null;
            currentHolder.UpdatedAtUtc = now;
        }

        if (targetGame.HallOfFameRank.HasValue)
        {
            targetGame.HallOfFameRank = null;
            targetGame.UpdatedAtUtc = now;
        }

        await db.SaveChangesAsync(ct);

        targetGame.HallOfFameRank = rank;
        targetGame.UpdatedAtUtc = now;

        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);

        return await GetSlotsAsync(ct);
    }
}
