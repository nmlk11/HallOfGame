using hallOfGameApi.Entities;
using Microsoft.EntityFrameworkCore;

namespace hallOfGameApi.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public const string SchemaName = "hallOfGame";
    public const string MigrationsHistoryTableName = "__EFMigrationsHistory";

    public DbSet<Game> Games => Set<Game>();
    public DbSet<GameCover> GameCovers => Set<GameCover>();
    public DbSet<Platform> Platforms => Set<Platform>();
    public DbSet<Company> Companies => Set<Company>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.HasDefaultSchema(SchemaName);

        modelBuilder.Entity<Platform>(entity =>
        {
            entity.ToTable("Platforms");
            entity.HasKey(p => p.Id);

            entity.Property(p => p.Name)
                .IsRequired()
                .HasMaxLength(100);

            entity.Property(p => p.Manufacturer)
                .HasMaxLength(100);

            entity.Property(p => p.Abbreviation)
                .HasMaxLength(20);

            entity.HasIndex(p => p.Name)
                .IsUnique();
        });

        modelBuilder.Entity<Company>(entity =>
        {
            entity.ToTable("Companies");
            entity.HasKey(c => c.Id);

            entity.Property(c => c.Name)
                .IsRequired()
                .HasMaxLength(150);

            entity.Property(c => c.Country)
                .HasMaxLength(100);

            entity.HasIndex(c => c.Name)
                .IsUnique();
        });

        modelBuilder.Entity<Game>(entity =>
        {
            entity.ToTable("Games", table =>
            {
                table.HasCheckConstraint(
                    "CK_Games_StartDate_Required_When_Started",
                    "\"Status\" = 0 OR \"StartDate\" IS NOT NULL");

                table.HasCheckConstraint(
                    "CK_Games_EndDate_After_StartDate",
                    "\"EndDate\" IS NULL OR \"StartDate\" IS NULL OR \"EndDate\" >= \"StartDate\"");

                table.HasCheckConstraint(
                    "CK_Games_HallOfFameRank_Valid",
                    "\"HallOfFameRank\" IS NULL OR (\"HallOfFameRank\" BETWEEN 1 AND 3 AND \"Status\" >= 1)");

                table.HasCheckConstraint(
                    "CK_Games_Rating_Range",
                    "\"Rating\" IS NULL OR (\"Rating\" BETWEEN 1 AND 10)");

                table.HasCheckConstraint(
                    "CK_Games_PlaytimeHours_NonNegative",
                    "\"PlaytimeHours\" IS NULL OR \"PlaytimeHours\" >= 0");
            });

            entity.HasKey(g => g.Id);

            entity.Property(g => g.Title)
                .IsRequired()
                .HasMaxLength(200);

            entity.Property(g => g.Status)
                .HasConversion<int>();

            entity.Property(g => g.Genre)
                .HasMaxLength(100);

            entity.Property(g => g.CoverImageUrl)
                .HasMaxLength(1000);

            entity.Property(g => g.Notes)
                .HasMaxLength(2000);

            entity.Property(g => g.PlaytimeHours)
                .HasPrecision(7, 1);

            entity.HasIndex(g => g.HallOfFameRank)
                .IsUnique()
                .HasFilter("\"HallOfFameRank\" IS NOT NULL");

            entity.HasIndex(g => new { g.Status, g.StartDate });

            entity.HasIndex(g => g.IgdbId);

            entity.HasOne(g => g.Cover)
                .WithOne(c => c.Game)
                .HasForeignKey<GameCover>(c => c.GameId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(g => g.Platform)
                .WithMany(p => p.Games)
                .HasForeignKey(g => g.PlatformId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(g => g.Studio)
                .WithMany(c => c.DevelopedGames)
                .HasForeignKey(g => g.StudioId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(g => g.Publisher)
                .WithMany(c => c.PublishedGames)
                .HasForeignKey(g => g.PublisherId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<GameCover>(entity =>
        {
            entity.ToTable("GameCovers");
            entity.HasKey(c => c.GameId);

            entity.Property(c => c.Data)
                .IsRequired()
                .HasColumnType("bytea");

            entity.Property(c => c.ContentType)
                .IsRequired()
                .HasMaxLength(100);

            entity.Property(c => c.UpdatedAtUtc)
                .IsRequired();
        });
    }
}
