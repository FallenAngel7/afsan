using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Afsan.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class WritingSprintSessions : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "FocusMinutes",
                table: "WritingLogs",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "SprintsCompleted",
                table: "WritingLogs",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.CreateTable(
                name: "WritingSprintSessions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    WorldId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    StoryId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    ChapterId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    StartedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    EndedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    FocusMinutes = table.Column<int>(type: "int", nullable: false),
                    TargetMinutes = table.Column<int>(type: "int", nullable: false),
                    WordsWritten = table.Column<int>(type: "int", nullable: false),
                    Completed = table.Column<bool>(type: "bit", nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WritingSprintSessions", x => x.Id);
                    table.CheckConstraint("CK_WritingSprintSessions_Minutes", "[FocusMinutes] >= 0 AND [TargetMinutes] > 0 AND [WordsWritten] >= 0");
                    table.ForeignKey(
                        name: "FK_WritingSprintSessions_Chapters_ChapterId",
                        column: x => x.ChapterId,
                        principalTable: "Chapters",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_WritingSprintSessions_Stories_StoryId",
                        column: x => x.StoryId,
                        principalTable: "Stories",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_WritingSprintSessions_Worlds_WorldId",
                        column: x => x.WorldId,
                        principalTable: "Worlds",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_WritingSprintSessions_ChapterId",
                table: "WritingSprintSessions",
                column: "ChapterId");

            migrationBuilder.CreateIndex(
                name: "IX_WritingSprintSessions_StoryId",
                table: "WritingSprintSessions",
                column: "StoryId");

            migrationBuilder.CreateIndex(
                name: "IX_WritingSprintSessions_WorldId_IsActive",
                table: "WritingSprintSessions",
                columns: new[] { "WorldId", "IsActive" });

            migrationBuilder.CreateIndex(
                name: "IX_WritingSprintSessions_WorldId_StartedAtUtc",
                table: "WritingSprintSessions",
                columns: new[] { "WorldId", "StartedAtUtc" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "WritingSprintSessions");

            migrationBuilder.DropColumn(
                name: "FocusMinutes",
                table: "WritingLogs");

            migrationBuilder.DropColumn(
                name: "SprintsCompleted",
                table: "WritingLogs");
        }
    }
}
