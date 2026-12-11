using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace hallOfGameApi.Data.Migrations;

/// <inheritdoc />
public partial class _20261211131141_AddIgdbAndGameCovers : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<DateTime>(
            name: "CoverUpdatedAtUtc",
            schema: "hallOfGame",
            table: "Games",
            type: "timestamp with time zone",
            nullable: true);

        migrationBuilder.AddColumn<long>(
            name: "IgdbId",
            schema: "hallOfGame",
            table: "Games",
            type: "bigint",
            nullable: true);

        migrationBuilder.CreateTable(
            name: "GameCovers",
            schema: "hallOfGame",
            columns: table => new
            {
                GameId = table.Column<int>(type: "integer", nullable: false),
                Data = table.Column<byte[]>(type: "bytea", nullable: false),
                ContentType = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_GameCovers", x => x.GameId);
                table.ForeignKey(
                    name: "FK_GameCovers_Games_GameId",
                    column: x => x.GameId,
                    principalSchema: "hallOfGame",
                    principalTable: "Games",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateIndex(
            name: "IX_Games_IgdbId",
            schema: "hallOfGame",
            table: "Games",
            column: "IgdbId");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "GameCovers",
            schema: "hallOfGame");

        migrationBuilder.DropIndex(
            name: "IX_Games_IgdbId",
            schema: "hallOfGame",
            table: "Games");

        migrationBuilder.DropColumn(
            name: "CoverUpdatedAtUtc",
            schema: "hallOfGame",
            table: "Games");

        migrationBuilder.DropColumn(
            name: "IgdbId",
            schema: "hallOfGame",
            table: "Games");
    }
}
