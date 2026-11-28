using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Afsan.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class ChapterImages : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "ChapterImages",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ChapterId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    WorldId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ImageUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    StoredFile = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    PromptUsed = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: false),
                    Style = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    AspectRatio = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: false),
                    IsCover = table.Column<bool>(type: "bit", nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ChapterImages", x => x.Id);
                    table.CheckConstraint("CK_ChapterImages_Aspect", "[AspectRatio] IN ('16:9','3:4','1:1')");
                    table.ForeignKey(
                        name: "FK_ChapterImages_Chapters_ChapterId",
                        column: x => x.ChapterId,
                        principalTable: "Chapters",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ChapterImages_Worlds_WorldId",
                        column: x => x.WorldId,
                        principalTable: "Worlds",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ChapterImages_ChapterId_IsActive",
                table: "ChapterImages",
                columns: new[] { "ChapterId", "IsActive" });

            migrationBuilder.CreateIndex(
                name: "IX_ChapterImages_ChapterId_IsCover",
                table: "ChapterImages",
                columns: new[] { "ChapterId", "IsCover" },
                unique: true,
                filter: "[IsActive] = 1 AND [IsCover] = 1");

            migrationBuilder.CreateIndex(
                name: "IX_ChapterImages_WorldId",
                table: "ChapterImages",
                column: "WorldId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ChapterImages");
        }
    }
}
