using hallOfGameApi.Data;
using hallOfGameApi.Dtos;
using hallOfGameApi.Entities;
using hallOfGameApi.Exceptions;
using Microsoft.EntityFrameworkCore;

namespace hallOfGameApi.Services;

public interface IGameService
{
    Task<IReadOnlyList<GameDto>> GetGamesAsync(GameFilterDto filter, CancellationToken ct = default);
    Task<GameDto> GetByIdAsync(int id, CancellationToken ct = default);
    Task<GameCoverDto> GetCoverAsync(int id, CancellationToken ct = default);
    Task<GameDto> CreateAsync(SaveGameDto dto, CancellationToken ct = default);
    Task<GameDto> UpdateAsync(int id, SaveGameDto dto, CancellationToken ct = default);
    Task<GameDto> PromoteToTimelineAsync(int id, PromoteToTimelineDto dto, CancellationToken ct = default);
    Task DeleteAsync(int id, CancellationToken ct = default);
}

public class GameService(
    AppDbContext db,
    ICoverDownloadService? coverDownloadService = null) : IGameService
{
    public async Task<IReadOnlyList<GameDto>> GetGamesAsync(GameFilterDto filter, CancellationToken ct = default)
    {
        IQueryable<Game> query = db.Games
            .AsNoTracking()
            .Include(g => g.Platform)
            .Include(g => g.Studio)
            .Include(g => g.Publisher);

        var scope = filter.Scope?.Trim().ToLowerInvariant();
        query = scope switch
        {
            "timeline" => query.Where(g => g.Status >= GameStatus.Running),
            "backlog" => query.Where(g => g.Status == GameStatus.Backlog),
            _ => query
        };

        if (filter.Status.HasValue)
        {
            query = query.Where(g => g.Status == filter.Status.Value);
        }

        if (filter.PlatformId.HasValue)
        {
            query = query.Where(g => g.PlatformId == filter.PlatformId.Value);
        }

        if (!string.IsNullOrWhiteSpace(filter.Search))
        {
            var pattern = $"%{filter.Search.Trim()}%";
            query = query.Where(g =>
                EF.Functions.ILike(g.Title, pattern) ||
                (g.Genre != null && EF.Functions.ILike(g.Genre, pattern)) ||
                (g.Platform != null && EF.Functions.ILike(g.Platform.Name, pattern)) ||
                (g.Studio != null && EF.Functions.ILike(g.Studio.Name, pattern)) ||
                (g.Publisher != null && EF.Functions.ILike(g.Publisher.Name, pattern)));
        }

        var ascending = string.Equals(filter.SortOrder?.Trim(), "asc", StringComparison.OrdinalIgnoreCase);

        if (scope == "backlog")
        {
            query = ascending
                ? query.OrderBy(g => g.CreatedAtUtc).ThenBy(g => g.Title)
                : query.OrderByDescending(g => g.CreatedAtUtc).ThenBy(g => g.Title);
        }
        else
        {
            query = ascending
                ? query.OrderBy(g => g.StartDate == null)
                    .ThenBy(g => g.StartDate)
                    .ThenBy(g => g.EndDate)
                    .ThenBy(g => g.Id)
                : query.OrderBy(g => g.StartDate == null)
                    .ThenByDescending(g => g.StartDate)
                    .ThenByDescending(g => g.EndDate)
                    .ThenByDescending(g => g.Id);
        }

        var games = await query.ToListAsync(ct);
        return games.Select(g => g.ToDto()).ToList();
    }

    public async Task<GameDto> GetByIdAsync(int id, CancellationToken ct = default)
    {
        var game = await LoadGameWithRelationsAsync(id, asNoTracking: true, ct)
            ?? throw new EntityNotFoundException($"Spiel mit ID {id} wurde nicht gefunden.");

        return game.ToDto();
    }

    public async Task<GameCoverDto> GetCoverAsync(int id, CancellationToken ct = default)
    {
        var cover = await db.GameCovers
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.GameId == id, ct)
            ?? throw new EntityNotFoundException($"Cover für Spiel mit ID {id} wurde nicht gefunden.");

        return new GameCoverDto(cover.Data, cover.ContentType, cover.UpdatedAtUtc);
    }

    public async Task<GameDto> CreateAsync(SaveGameDto dto, CancellationToken ct = default)
    {
        var title = await ValidateAndNormalizeAsync(dto, ct);
        var normalizedCoverUrl = GameMappings.NormalizeOptional(dto.CoverImageUrl);

        DownloadedCover? downloadedCover = null;
        if (!dto.RemoveCover && ShouldDownloadCoverUrl(normalizedCoverUrl) && coverDownloadService is not null)
        {
            downloadedCover = await coverDownloadService.DownloadAsync(normalizedCoverUrl!, ct);
        }

        var (studioId, publisherId) = await ResolveOrCreateCompaniesAsync(dto, ct);
        var now = DateTime.UtcNow;

        var game = new Game
        {
            Title = title,
            Status = dto.Status,
            StartDate = dto.StartDate,
            EndDate = dto.EndDate,
            PlatformId = dto.PlatformId,
            StudioId = studioId,
            PublisherId = publisherId,
            ReleaseYear = dto.ReleaseYear,
            Genre = GameMappings.NormalizeOptional(dto.Genre),
            CoverImageUrl = downloadedCover is not null || dto.RemoveCover ? null : normalizedCoverUrl,
            CoverUpdatedAtUtc = downloadedCover is not null ? now : null,
            IgdbId = dto.IgdbId,
            PlaytimeHours = dto.PlaytimeHours.HasValue
                ? Math.Round(dto.PlaytimeHours.Value, 1, MidpointRounding.AwayFromZero)
                : null,
            Rating = dto.Rating,
            Notes = GameMappings.NormalizeOptional(dto.Notes),
            CreatedAtUtc = now,
            UpdatedAtUtc = now
        };

        if (downloadedCover is not null)
        {
            game.Cover = new GameCover
            {
                Data = downloadedCover.Data,
                ContentType = downloadedCover.ContentType,
                UpdatedAtUtc = now
            };
        }

        db.Games.Add(game);
        await db.SaveChangesAsync(ct);

        var created = await LoadGameWithRelationsAsync(game.Id, asNoTracking: true, ct);
        return created!.ToDto();
    }

    public async Task<GameDto> UpdateAsync(int id, SaveGameDto dto, CancellationToken ct = default)
    {
        var game = await db.Games.FirstOrDefaultAsync(g => g.Id == id, ct)
            ?? throw new EntityNotFoundException($"Spiel mit ID {id} wurde nicht gefunden.");

        var title = await ValidateAndNormalizeAsync(dto, ct);
        var normalizedCoverUrl = GameMappings.NormalizeOptional(dto.CoverImageUrl);

        DownloadedCover? downloadedCover = null;
        if (!dto.RemoveCover && ShouldDownloadCoverUrl(normalizedCoverUrl) && coverDownloadService is not null)
        {
            downloadedCover = await coverDownloadService.DownloadAsync(normalizedCoverUrl!, ct);
        }

        var (studioId, publisherId) = await ResolveOrCreateCompaniesAsync(dto, ct);
        var now = DateTime.UtcNow;

        game.Title = title;
        game.Status = dto.Status;
        game.StartDate = dto.StartDate;
        game.EndDate = dto.EndDate;
        game.PlatformId = dto.PlatformId;
        game.StudioId = studioId;
        game.PublisherId = publisherId;
        game.ReleaseYear = dto.ReleaseYear;
        game.Genre = GameMappings.NormalizeOptional(dto.Genre);
        game.IgdbId = dto.IgdbId ?? game.IgdbId;
        game.PlaytimeHours = dto.PlaytimeHours.HasValue
            ? Math.Round(dto.PlaytimeHours.Value, 1, MidpointRounding.AwayFromZero)
            : null;
        game.Rating = dto.Rating;
        game.Notes = GameMappings.NormalizeOptional(dto.Notes);
        game.UpdatedAtUtc = now;

        if (dto.RemoveCover)
        {
            var existingCover = await db.GameCovers.FirstOrDefaultAsync(c => c.GameId == id, ct);
            if (existingCover is not null)
            {
                db.GameCovers.Remove(existingCover);
            }

            game.CoverUpdatedAtUtc = null;
            game.CoverImageUrl = null;
        }
        else if (downloadedCover is not null)
        {
            var existingCover = await db.GameCovers.FirstOrDefaultAsync(c => c.GameId == id, ct);
            if (existingCover is not null)
            {
                existingCover.Data = downloadedCover.Data;
                existingCover.ContentType = downloadedCover.ContentType;
                existingCover.UpdatedAtUtc = now;
            }
            else
            {
                db.GameCovers.Add(new GameCover
                {
                    GameId = id,
                    Data = downloadedCover.Data,
                    ContentType = downloadedCover.ContentType,
                    UpdatedAtUtc = now
                });
            }

            game.CoverUpdatedAtUtc = now;
            game.CoverImageUrl = null;
        }
        else if (!IsInternalCoverUrl(normalizedCoverUrl))
        {
            game.CoverImageUrl = normalizedCoverUrl;
        }

        if (dto.Status == GameStatus.Backlog)
        {
            game.HallOfFameRank = null;
        }

        await db.SaveChangesAsync(ct);

        var updated = await LoadGameWithRelationsAsync(game.Id, asNoTracking: true, ct);
        return updated!.ToDto();
    }

    public async Task<GameDto> PromoteToTimelineAsync(int id, PromoteToTimelineDto dto, CancellationToken ct = default)
    {
        var game = await db.Games.FirstOrDefaultAsync(g => g.Id == id, ct)
            ?? throw new EntityNotFoundException($"Spiel mit ID {id} wurde nicht gefunden.");

        if (!Enum.IsDefined(dto.Status) || dto.Status < GameStatus.Running)
        {
            throw new DomainValidationException("Beim Überführen in die Timeline muss mindestens der Status 'Laufend' gewählt werden.");
        }

        ValidateDates(dto.Status, dto.StartDate, dto.EndDate);

        if (dto.PlatformId.HasValue)
        {
            var platformExists = await db.Platforms.AnyAsync(p => p.Id == dto.PlatformId.Value, ct);
            if (!platformExists)
            {
                throw new DomainValidationException("Die ausgewählte Plattform existiert nicht.");
            }
        }

        game.Status = dto.Status;
        game.StartDate = dto.StartDate;
        game.EndDate = dto.EndDate;
        game.PlatformId = dto.PlatformId ?? game.PlatformId;
        game.UpdatedAtUtc = DateTime.UtcNow;

        await db.SaveChangesAsync(ct);

        var updated = await LoadGameWithRelationsAsync(game.Id, asNoTracking: true, ct);
        return updated!.ToDto();
    }

    public async Task DeleteAsync(int id, CancellationToken ct = default)
    {
        var game = await db.Games.FirstOrDefaultAsync(g => g.Id == id, ct)
            ?? throw new EntityNotFoundException($"Spiel mit ID {id} wurde nicht gefunden.");

        db.Games.Remove(game);
        await db.SaveChangesAsync(ct);
    }

    private async Task<(int? StudioId, int? PublisherId)> ResolveOrCreateCompaniesAsync(
        SaveGameDto dto,
        CancellationToken ct)
    {
        var studioId = dto.StudioId;
        var publisherId = dto.PublisherId;

        var studioName = studioId is null ? GameMappings.NormalizeOptional(dto.StudioNameToCreate) : null;
        var publisherName = publisherId is null ? GameMappings.NormalizeOptional(dto.PublisherNameToCreate) : null;

        if (studioName is null && publisherName is null)
        {
            return (studioId, publisherId);
        }

        var sameCompany = studioName is not null &&
            publisherName is not null &&
            string.Equals(studioName, publisherName, StringComparison.OrdinalIgnoreCase);

        if (sameCompany)
        {
            var company = await FindOrCreateCompanyAsync(studioName!, needStudio: true, needPublisher: true, ct);
            return (company.Id, company.Id);
        }

        if (studioName is not null)
        {
            var studio = await FindOrCreateCompanyAsync(studioName, needStudio: true, needPublisher: false, ct);
            studioId = studio.Id;
        }

        if (publisherName is not null)
        {
            var publisher = await FindOrCreateCompanyAsync(publisherName, needStudio: false, needPublisher: true, ct);
            publisherId = publisher.Id;
        }

        return (studioId, publisherId);
    }

    private async Task<Company> FindOrCreateCompanyAsync(
        string name,
        bool needStudio,
        bool needPublisher,
        CancellationToken ct)
    {
        if (name.Length > 150)
        {
            name = name[..150].TrimEnd();
        }

        var lowered = name.ToLowerInvariant();
        var existing = await db.Companies
            .FirstOrDefaultAsync(c => c.Name.ToLower() == lowered, ct);

        if (existing is not null)
        {
            var changed = false;
            if (needStudio && !existing.IsStudio)
            {
                existing.IsStudio = true;
                changed = true;
            }

            if (needPublisher && !existing.IsPublisher)
            {
                existing.IsPublisher = true;
                changed = true;
            }

            if (changed)
            {
                await db.SaveChangesAsync(ct);
            }

            return existing;
        }

        var created = new Company
        {
            Name = name,
            IsStudio = needStudio,
            IsPublisher = needPublisher,
            Country = null
        };

        db.Companies.Add(created);
        await db.SaveChangesAsync(ct);
        return created;
    }

    private static bool ShouldDownloadCoverUrl(string? url) =>
        !string.IsNullOrWhiteSpace(url) && !IsInternalCoverUrl(url);

    private static bool IsInternalCoverUrl(string? url) =>
        !string.IsNullOrWhiteSpace(url) &&
        url.StartsWith("/api/games/", StringComparison.OrdinalIgnoreCase);

    private async Task<Game?> LoadGameWithRelationsAsync(int id, bool asNoTracking, CancellationToken ct)
    {
        IQueryable<Game> query = db.Games
            .Include(g => g.Platform)
            .Include(g => g.Studio)
            .Include(g => g.Publisher);

        if (asNoTracking)
        {
            query = query.AsNoTracking();
        }

        return await query.FirstOrDefaultAsync(g => g.Id == id, ct);
    }

    private async Task<string> ValidateAndNormalizeAsync(SaveGameDto dto, CancellationToken ct)
    {
        var title = dto.Title?.Trim();
        if (string.IsNullOrWhiteSpace(title))
        {
            throw new DomainValidationException("Der Spieltitel darf nicht leer sein.");
        }

        if (title.Length > 200)
        {
            throw new DomainValidationException("Der Spieltitel darf maximal 200 Zeichen lang sein.");
        }

        if (!Enum.IsDefined(dto.Status))
        {
            throw new DomainValidationException("Ungültiger Spielstatus.");
        }

        ValidateDates(dto.Status, dto.StartDate, dto.EndDate);

        if (dto.Rating.HasValue && dto.Rating.Value is < 1 or > 10)
        {
            throw new DomainValidationException("Die Bewertung muss zwischen 1 und 10 liegen.");
        }

        if (dto.PlaytimeHours.HasValue && dto.PlaytimeHours.Value is < 0 or >= 1000000)
        {
            throw new DomainValidationException("Die Spielzeit muss zwischen 0 und 999999,9 Stunden liegen.");
        }

        if (dto.ReleaseYear.HasValue && dto.ReleaseYear.Value is < 1950 or > 2100)
        {
            throw new DomainValidationException("Das Erscheinungsjahr muss zwischen 1950 und 2100 liegen.");
        }

        if (dto.IgdbId.HasValue && dto.IgdbId.Value <= 0)
        {
            throw new DomainValidationException("Die IGDB-ID muss größer als 0 sein.");
        }

        if (dto.PlatformId.HasValue)
        {
            var exists = await db.Platforms.AnyAsync(p => p.Id == dto.PlatformId.Value, ct);
            if (!exists)
            {
                throw new DomainValidationException("Die ausgewählte Plattform existiert nicht.");
            }
        }

        if (dto.StudioId.HasValue)
        {
            var studio = await db.Companies.AsNoTracking().FirstOrDefaultAsync(c => c.Id == dto.StudioId.Value, ct)
                ?? throw new DomainValidationException("Das ausgewählte Entwicklerstudio existiert nicht.");

            if (!studio.IsStudio)
            {
                throw new DomainValidationException($"'{studio.Name}' ist nicht als Entwicklerstudio freigeschaltet.");
            }
        }

        if (dto.PublisherId.HasValue)
        {
            var publisher = await db.Companies.AsNoTracking().FirstOrDefaultAsync(c => c.Id == dto.PublisherId.Value, ct)
                ?? throw new DomainValidationException("Der ausgewählte Publisher existiert nicht.");

            if (!publisher.IsPublisher)
            {
                throw new DomainValidationException($"'{publisher.Name}' ist nicht als Publisher freigeschaltet.");
            }
        }

        return title;
    }

    private static void ValidateDates(GameStatus status, DateOnly? startDate, DateOnly? endDate)
    {
        if (status >= GameStatus.Running && startDate is null)
        {
            throw new DomainValidationException("Für Spiele ab dem Status 'Laufend' ist ein Startdatum erforderlich.");
        }

        if (endDate.HasValue && startDate is null)
        {
            throw new DomainValidationException("Ein Enddatum kann nicht ohne Startdatum gesetzt werden.");
        }

        if (startDate.HasValue && endDate.HasValue && endDate.Value < startDate.Value)
        {
            throw new DomainValidationException("Das Enddatum darf nicht vor dem Startdatum liegen.");
        }
    }
}
