using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace hallOfGameApi.Data.Migrations;

/// <inheritdoc />
public partial class _20261206112245_InitialCreate : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.EnsureSchema(
            name: "hallOfGame");

        migrationBuilder.CreateTable(
            name: "Companies",
            schema: "hallOfGame",
            columns: table => new
            {
                Id = table.Column<int>(type: "integer", nullable: false)
                    .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                Name = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
                IsStudio = table.Column<bool>(type: "boolean", nullable: false),
                IsPublisher = table.Column<bool>(type: "boolean", nullable: false),
                Country = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Companies", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "Platforms",
            schema: "hallOfGame",
            columns: table => new
            {
                Id = table.Column<int>(type: "integer", nullable: false)
                    .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                Name = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                Manufacturer = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true),
                Abbreviation = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Platforms", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "Games",
            schema: "hallOfGame",
            columns: table => new
            {
                Id = table.Column<int>(type: "integer", nullable: false)
                    .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                Title = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                Status = table.Column<int>(type: "integer", nullable: false),
                StartDate = table.Column<DateOnly>(type: "date", nullable: true),
                EndDate = table.Column<DateOnly>(type: "date", nullable: true),
                PlatformId = table.Column<int>(type: "integer", nullable: true),
                StudioId = table.Column<int>(type: "integer", nullable: true),
                PublisherId = table.Column<int>(type: "integer", nullable: true),
                ReleaseYear = table.Column<int>(type: "integer", nullable: true),
                Genre = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true),
                CoverImageUrl = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: true),
                PlaytimeHours = table.Column<decimal>(type: "numeric(7,1)", precision: 7, scale: 1, nullable: true),
                Rating = table.Column<int>(type: "integer", nullable: true),
                Notes = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: true),
                HallOfFameRank = table.Column<int>(type: "integer", nullable: true),
                CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_Games", x => x.Id);
                table.CheckConstraint("CK_Games_EndDate_After_StartDate", "\"EndDate\" IS NULL OR \"StartDate\" IS NULL OR \"EndDate\" >= \"StartDate\"");
                table.CheckConstraint("CK_Games_HallOfFameRank_Valid", "\"HallOfFameRank\" IS NULL OR (\"HallOfFameRank\" BETWEEN 1 AND 3 AND \"Status\" >= 1)");
                table.CheckConstraint("CK_Games_PlaytimeHours_NonNegative", "\"PlaytimeHours\" IS NULL OR \"PlaytimeHours\" >= 0");
                table.CheckConstraint("CK_Games_Rating_Range", "\"Rating\" IS NULL OR (\"Rating\" BETWEEN 1 AND 10)");
                table.CheckConstraint("CK_Games_StartDate_Required_When_Started", "\"Status\" = 0 OR \"StartDate\" IS NOT NULL");
                table.ForeignKey(
                    name: "FK_Games_Companies_PublisherId",
                    column: x => x.PublisherId,
                    principalSchema: "hallOfGame",
                    principalTable: "Companies",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_Games_Companies_StudioId",
                    column: x => x.StudioId,
                    principalSchema: "hallOfGame",
                    principalTable: "Companies",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_Games_Platforms_PlatformId",
                    column: x => x.PlatformId,
                    principalSchema: "hallOfGame",
                    principalTable: "Platforms",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateIndex(
            name: "IX_Companies_Name",
            schema: "hallOfGame",
            table: "Companies",
            column: "Name",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_Games_HallOfFameRank",
            schema: "hallOfGame",
            table: "Games",
            column: "HallOfFameRank",
            unique: true,
            filter: "\"HallOfFameRank\" IS NOT NULL");

        migrationBuilder.CreateIndex(
            name: "IX_Games_PlatformId",
            schema: "hallOfGame",
            table: "Games",
            column: "PlatformId");

        migrationBuilder.CreateIndex(
            name: "IX_Games_PublisherId",
            schema: "hallOfGame",
            table: "Games",
            column: "PublisherId");

        migrationBuilder.CreateIndex(
            name: "IX_Games_Status_StartDate",
            schema: "hallOfGame",
            table: "Games",
            columns: new[] { "Status", "StartDate" });

        migrationBuilder.CreateIndex(
            name: "IX_Games_StudioId",
            schema: "hallOfGame",
            table: "Games",
            column: "StudioId");

        migrationBuilder.CreateIndex(
            name: "IX_Platforms_Name",
            schema: "hallOfGame",
            table: "Platforms",
            column: "Name",
            unique: true);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "Games",
            schema: "hallOfGame");

        migrationBuilder.DropTable(
            name: "Companies",
            schema: "hallOfGame");

        migrationBuilder.DropTable(
            name: "Platforms",
            schema: "hallOfGame");
    }
}
