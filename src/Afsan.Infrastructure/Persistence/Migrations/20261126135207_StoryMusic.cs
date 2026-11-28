using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Afsan.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class StoryMusic : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "WorldMusicTracks",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    WorldId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Artist = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    FileUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    ContentType = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    StoredFile = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                    DurationSeconds = table.Column<int>(type: "int", nullable: true),
                    FileSizeBytes = table.Column<long>(type: "bigint", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    Version = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WorldMusicTracks", x => x.Id);
                    table.CheckConstraint("CK_WorldMusicTracks_Size", "[FileSizeBytes] > 0");
                    table.ForeignKey(
                        name: "FK_WorldMusicTracks_Worlds_WorldId",
                        column: x => x.WorldId,
                        principalTable: "Worlds",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "StoryMusicTracks",
                columns: table => new
                {
                    StoryId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TrackId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    OrderIndex = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_StoryMusicTracks", x => new { x.StoryId, x.TrackId });
                    table.ForeignKey(
                        name: "FK_StoryMusicTracks_Stories_StoryId",
                        column: x => x.StoryId,
                        principalTable: "Stories",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_StoryMusicTracks_WorldMusicTracks_TrackId",
                        column: x => x.TrackId,
                        principalTable: "WorldMusicTracks",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_StoryMusicTracks_StoryId_OrderIndex",
                table: "StoryMusicTracks",
                columns: new[] { "StoryId", "OrderIndex" });

            migrationBuilder.CreateIndex(
                name: "IX_StoryMusicTracks_TrackId",
                table: "StoryMusicTracks",
                column: "TrackId");

            migrationBuilder.CreateIndex(
                name: "IX_WorldMusicTracks_WorldId_IsActive",
                table: "WorldMusicTracks",
                columns: new[] { "WorldId", "IsActive" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "StoryMusicTracks");

            migrationBuilder.DropTable(
                name: "WorldMusicTracks");
        }
    }
}
