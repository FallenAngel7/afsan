using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Afsan.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class ChapterAiSummary : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "ChapterSummaries",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ChapterId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    WorldId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Logline = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    KeyBeatsJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    CharacterArcsJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    OpenThreadsJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    ToneAndPacing = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
                    SourceWordCount = table.Column<int>(type: "int", nullable: false),
                    SourceContentHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    GeneratedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    Version = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ChapterSummaries", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ChapterSummaries_Chapters_ChapterId",
                        column: x => x.ChapterId,
                        principalTable: "Chapters",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ChapterSummaries_Worlds_WorldId",
                        column: x => x.WorldId,
                        principalTable: "Worlds",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ChapterSummaries_ChapterId",
                table: "ChapterSummaries",
                column: "ChapterId",
                unique: true,
                filter: "[IsActive] = 1");

            migrationBuilder.CreateIndex(
                name: "IX_ChapterSummaries_WorldId_IsActive",
                table: "ChapterSummaries",
                columns: new[] { "WorldId", "IsActive" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ChapterSummaries");
        }
    }
}
