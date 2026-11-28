using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Afsan.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class ChapterCharacterArc : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "ChapterCharacterArcs",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    WorldId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    StoryId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ChapterId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CharacterId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Role = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    EmotionalState = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: true),
                    ArcNote = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    Source = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    Version = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ChapterCharacterArcs", x => x.Id);
                    table.CheckConstraint("CK_ChapterCharacterArcs_Role", "[Role] IN ('pov','present','mentioned')");
                    table.CheckConstraint("CK_ChapterCharacterArcs_Source", "[Source] IN ('auto','ai','manual')");
                    table.ForeignKey(
                        name: "FK_ChapterCharacterArcs_Chapters_ChapterId",
                        column: x => x.ChapterId,
                        principalTable: "Chapters",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ChapterCharacterArcs_Characters_CharacterId",
                        column: x => x.CharacterId,
                        principalTable: "Characters",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ChapterCharacterArcs_Stories_StoryId",
                        column: x => x.StoryId,
                        principalTable: "Stories",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ChapterCharacterArcs_Worlds_WorldId",
                        column: x => x.WorldId,
                        principalTable: "Worlds",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ChapterCharacterArcs_ChapterId_CharacterId",
                table: "ChapterCharacterArcs",
                columns: new[] { "ChapterId", "CharacterId" },
                unique: true,
                filter: "[IsActive] = 1");

            migrationBuilder.CreateIndex(
                name: "IX_ChapterCharacterArcs_ChapterId_IsActive",
                table: "ChapterCharacterArcs",
                columns: new[] { "ChapterId", "IsActive" });

            migrationBuilder.CreateIndex(
                name: "IX_ChapterCharacterArcs_CharacterId",
                table: "ChapterCharacterArcs",
                column: "CharacterId");

            migrationBuilder.CreateIndex(
                name: "IX_ChapterCharacterArcs_StoryId_CharacterId_IsActive",
                table: "ChapterCharacterArcs",
                columns: new[] { "StoryId", "CharacterId", "IsActive" });

            migrationBuilder.CreateIndex(
                name: "IX_ChapterCharacterArcs_WorldId_IsActive",
                table: "ChapterCharacterArcs",
                columns: new[] { "WorldId", "IsActive" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ChapterCharacterArcs");
        }
    }
}
