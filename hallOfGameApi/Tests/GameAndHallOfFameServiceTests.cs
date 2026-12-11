using hallOfGameApi.Data;
using hallOfGameApi.Dtos;
using hallOfGameApi.Entities;
using hallOfGameApi.Exceptions;
using hallOfGameApi.Services;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace hallOfGameApi.Tests;

[Collection(PostgresDatabaseCollection.CollectionName)]
public class GameAndHallOfFameServiceTests(PostgresDatabaseFixture fixture) : IAsyncLifetime
{
    public Task InitializeAsync() => fixture.ResetDatabaseAsync();

    public Task DisposeAsync() => Task.CompletedTask;

    [Fact]
    public async Task Migrations_CreateExpectedTablesInHallOfGameSchema()
    {
        await using var db = fixture.CreateDbContext();

        var tables = await db.Database
            .SqlQueryRaw<string>(
                """
                SELECT table_name AS "Value"
                FROM information_schema.tables
                WHERE table_schema = 'hallOfGame'
                ORDER BY table_name;
                """)
            .ToListAsync();

        Assert.Contains("Companies", tables);
        Assert.Contains("GameCovers", tables);
        Assert.Contains("Games", tables);
        Assert.Contains("Platforms", tables);
        Assert.Contains("__EFMigrationsHistory", tables);
    }

    [Fact]
    public async Task SharedGamesTable_TimelineExcludesBacklog_AndBacklogAllowsNullDates()
    {
        await using var db = fixture.CreateDbContext();
        var platformService = new PlatformService(db);
        var gameService = new GameService(db);

        var ps5 = await platformService.CreateAsync(new SavePlatformDto("PlayStation 5", "Sony", "PS5"));

        var backlogGame = await gameService.CreateAsync(new SaveGameDto(
            Title: "GTA VI",
            Status: GameStatus.Backlog,
            StartDate: null,
            EndDate: null,
            PlatformId: null,
            StudioId: null,
            PublisherId: null,
            ReleaseYear: 2026,
            Genre: "Open World",
            CoverImageUrl: null,
            PlaytimeHours: null,
            Rating: null,
            Notes: "Auf der Wunschliste"));

        var runningGame = await gameService.CreateAsync(new SaveGameDto(
            Title: "Elden Ring",
            Status: GameStatus.Running,
            StartDate: new DateOnly(2026, 2, 10),
            EndDate: null,
            PlatformId: ps5.Id,
            StudioId: null,
            PublisherId: null,
            ReleaseYear: 2022,
            Genre: "Action-RPG",
            CoverImageUrl: null,
            PlaytimeHours: 42.56m,
            Rating: 10,
            Notes: "Aktueller Durchlauf"));

        var completedGame = await gameService.CreateAsync(new SaveGameDto(
            Title: "Astro Bot",
            Status: GameStatus.HundredPercent,
            StartDate: new DateOnly(2026, 1, 5),
            EndDate: new DateOnly(2026, 1, 20),
            PlatformId: ps5.Id,
            StudioId: null,
            PublisherId: null,
            ReleaseYear: 2024,
            Genre: "Platformer",
            CoverImageUrl: null,
            PlaytimeHours: 18.2m,
            Rating: 10,
            Notes: "Platin!"));

        Assert.Null(backlogGame.StartDate);
        Assert.Null(backlogGame.EndDate);
        Assert.Equal(42.6m, runningGame.PlaytimeHours);

        var timeline = await gameService.GetGamesAsync(new GameFilterDto(Scope: "timeline"));
        var backlog = await gameService.GetGamesAsync(new GameFilterDto(Scope: "backlog"));
        var all = await gameService.GetGamesAsync(new GameFilterDto(Scope: "all"));

        Assert.Equal(2, timeline.Count);
        Assert.DoesNotContain(timeline, g => g.Status == GameStatus.Backlog);
        Assert.Equal(runningGame.Id, timeline[0].Id);
        Assert.Equal(completedGame.Id, timeline[1].Id);

        Assert.Single(backlog);
        Assert.Equal(backlogGame.Id, backlog[0].Id);

        Assert.Equal(3, all.Count);
    }

    [Fact]
    public async Task StartDateRequiredWhenStatusAtLeastRunning_InServiceAndPostgresConstraint()
    {
        await using var db = fixture.CreateDbContext();
        var gameService = new GameService(db);

        await Assert.ThrowsAsync<DomainValidationException>(() =>
            gameService.CreateAsync(new SaveGameDto(
                Title: "Hollow Knight",
                Status: GameStatus.Running,
                StartDate: null,
                EndDate: null,
                PlatformId: null,
                StudioId: null,
                PublisherId: null,
                ReleaseYear: 2017,
                Genre: "Metroidvania",
                CoverImageUrl: null,
                PlaytimeHours: null,
                Rating: null,
                Notes: null)));

        // Direkter Insert unter Umgehung des Services muss am PostgreSQL Check-Constraint scheitern
        db.Games.Add(new Game
        {
            Title = "Raw Invalid Timeline Entry",
            Status = GameStatus.Story,
            StartDate = null,
            CreatedAtUtc = DateTime.UtcNow,
            UpdatedAtUtc = DateTime.UtcNow
        });

        var dbEx = await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
        var pgEx = Assert.IsType<PostgresException>(dbEx.InnerException);
        Assert.Equal(PostgresErrorCodes.CheckViolation, pgEx.SqlState);
    }

    [Fact]
    public async Task PromoteToTimeline_UpdatesSameRowAndMovesGameFromBacklogToTimeline()
    {
        await using var db = fixture.CreateDbContext();
        var platformService = new PlatformService(db);
        var gameService = new GameService(db);

        var pc = await platformService.CreateAsync(new SavePlatformDto("PC", "Custom", "PC"));

        var created = await gameService.CreateAsync(new SaveGameDto(
            Title: "Baldur's Gate 3",
            Status: GameStatus.Backlog,
            StartDate: null,
            EndDate: null,
            PlatformId: null,
            StudioId: null,
            PublisherId: null,
            ReleaseYear: 2023,
            Genre: "CRPG",
            CoverImageUrl: null,
            PlaytimeHours: null,
            Rating: null,
            Notes: null));

        var promoted = await gameService.PromoteToTimelineAsync(
            created.Id,
            new PromoteToTimelineDto(
                Status: GameStatus.Running,
                StartDate: new DateOnly(2026, 3, 1),
                EndDate: null,
                PlatformId: pc.Id));

        Assert.Equal(created.Id, promoted.Id);
        Assert.Equal(GameStatus.Running, promoted.Status);
        Assert.Equal(new DateOnly(2026, 3, 1), promoted.StartDate);
        Assert.Equal("PC", promoted.Platform?.Name);

        var backlog = await gameService.GetGamesAsync(new GameFilterDto(Scope: "backlog"));
        var timeline = await gameService.GetGamesAsync(new GameFilterDto(Scope: "timeline"));

        Assert.Empty(backlog);
        Assert.Single(timeline);
        Assert.Equal(created.Id, timeline[0].Id);
    }

    [Fact]
    public async Task HallOfFame_EnforcesTimelineEligibility_AndSwapsRanksWithoutUniqueViolation()
    {
        await using var db = fixture.CreateDbContext();
        var gameService = new GameService(db);
        var hofService = new HallOfFameService(db);

        var backlogGame = await gameService.CreateAsync(new SaveGameDto(
            "Backlog Title", GameStatus.Backlog, null, null, null, null, null, null, null, null, null, null, null));

        var gameA = await gameService.CreateAsync(new SaveGameDto(
            "The Witcher 3", GameStatus.HundredPercent, new DateOnly(2025, 5, 1), new DateOnly(2025, 7, 1),
            null, null, null, 2015, "RPG", null, 130m, 10, null));

        var gameB = await gameService.CreateAsync(new SaveGameDto(
            "Zelda: Breath of the Wild", GameStatus.Story, new DateOnly(2025, 8, 1), new DateOnly(2025, 9, 10),
            null, null, null, 2017, "Adventure", null, 85m, 10, null));

        var gameC = await gameService.CreateAsync(new SaveGameDto(
            "Cyberpunk 2077", GameStatus.HundredPercent, new DateOnly(2025, 10, 1), new DateOnly(2025, 11, 15),
            null, null, null, 2020, "RPG", null, 95m, 9, null));

        // Backlog-Spiel darf nicht in die Hall of Fame
        await Assert.ThrowsAsync<DomainValidationException>(() =>
            hofService.AssignSlotAsync(1, new AssignHallOfFameSlotDto(backlogGame.Id)));

        await hofService.AssignSlotAsync(1, new AssignHallOfFameSlotDto(gameA.Id));
        await hofService.AssignSlotAsync(2, new AssignHallOfFameSlotDto(gameB.Id));
        var slots = await hofService.AssignSlotAsync(3, new AssignHallOfFameSlotDto(gameC.Id));

        Assert.Equal(gameA.Id, slots[0].Game?.Id);
        Assert.Equal(gameB.Id, slots[1].Game?.Id);
        Assert.Equal(gameC.Id, slots[2].Game?.Id);

        // Spiel B wechselt von Platz 2 auf Platz 1 -> Platz 1 wird B, Platz 2 frei, A verliert Rang
        var afterSwap = await hofService.AssignSlotAsync(1, new AssignHallOfFameSlotDto(gameB.Id));
        Assert.Equal(gameB.Id, afterSwap[0].Game?.Id);
        Assert.Null(afterSwap[1].Game);
        Assert.Equal(gameC.Id, afterSwap[2].Game?.Id);

        var reloadedA = await gameService.GetByIdAsync(gameA.Id);
        Assert.Null(reloadedA.HallOfFameRank);

        // Zurücksetzen eines Hall-of-Fame-Spiels in den Backlog entfernt automatisch den HallOfFameRank
        await gameService.UpdateAsync(gameB.Id, new SaveGameDto(
            gameB.Title, GameStatus.Backlog, null, null, null, null, null, 2017, "Adventure", null, null, null, null));

        var afterBacklogReset = await hofService.GetSlotsAsync();
        Assert.Null(afterBacklogReset[0].Game);
    }

    [Fact]
    public async Task MasterData_SearchILike_DuplicateProtection_AndRestrictDeleteProtection()
    {
        await using var db = fixture.CreateDbContext();
        var platformService = new PlatformService(db);
        var companyService = new CompanyService(db);
        var gameService = new GameService(db);

        var switchPlatform = await platformService.CreateAsync(new SavePlatformDto("Nintendo Switch", "Nintendo", "NSW"));
        var fromSoftware = await companyService.CreateAsync(new SaveCompanyDto("FromSoftware", IsStudio: true, IsPublisher: false, "Japan"));
        var bandai = await companyService.CreateAsync(new SaveCompanyDto("Bandai Namco", IsStudio: false, IsPublisher: true, "Japan"));

        // Case-insensitive Duplikatschutz
        await Assert.ThrowsAsync<DomainConflictException>(() =>
            platformService.CreateAsync(new SavePlatformDto("nintendo switch", "Nintendo", "NSW")));

        await Assert.ThrowsAsync<DomainConflictException>(() =>
            companyService.CreateAsync(new SaveCompanyDto("fromsoftware", IsStudio: true, IsPublisher: true, "Japan")));

        // Rollenprüfung Studio vs. Publisher
        await Assert.ThrowsAsync<DomainValidationException>(() =>
            gameService.CreateAsync(new SaveGameDto(
                "Dark Souls Remastered",
                GameStatus.Story,
                new DateOnly(2025, 4, 1),
                new DateOnly(2025, 4, 25),
                switchPlatform.Id,
                StudioId: bandai.Id, // Bandai ist nur als Publisher markiert!
                PublisherId: bandai.Id,
                ReleaseYear: 2018,
                Genre: "Action-RPG",
                CoverImageUrl: null,
                PlaytimeHours: 40m,
                Rating: 9,
                Notes: null)));

        var game = await gameService.CreateAsync(new SaveGameDto(
            "Dark Souls Remastered",
            GameStatus.Story,
            new DateOnly(2025, 4, 1),
            new DateOnly(2025, 4, 25),
            switchPlatform.Id,
            StudioId: fromSoftware.Id,
            PublisherId: bandai.Id,
            ReleaseYear: 2018,
            Genre: "Action-RPG",
            CoverImageUrl: null,
            PlaytimeHours: 40m,
            Rating: 9,
            Notes: null));

        // PostgreSQL ILike Suche über Studio-Namen
        var foundByStudio = await gameService.GetGamesAsync(new GameFilterDto(Scope: "timeline", Search: "fromsoft"));
        Assert.Single(foundByStudio);
        Assert.Equal(game.Id, foundByStudio[0].Id);

        // Löschschutz für referenzierte Plattformen und Firmen
        await Assert.ThrowsAsync<DomainConflictException>(() => platformService.DeleteAsync(switchPlatform.Id));
        await Assert.ThrowsAsync<DomainConflictException>(() => companyService.DeleteAsync(fromSoftware.Id));
    }
}
