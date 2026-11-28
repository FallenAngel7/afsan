using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Afsan.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class MapIllustrations : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "MapIllustrations",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    MapId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Provider = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: false),
                    Style = table.Column<string>(type: "nvarchar(24)", maxLength: 24, nullable: false),
                    Prompt = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    StoredFile = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                    ContentType = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                    Width = table.Column<int>(type: "int", nullable: false),
                    Height = table.Column<int>(type: "int", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MapIllustrations", x => x.Id);
                    table.CheckConstraint("CK_Illustrations_Provider", "[Provider] IN ('openai','gemini')");
                    table.CheckConstraint("CK_Illustrations_Size", "[Width] > 0 AND [Height] > 0");
                    table.CheckConstraint("CK_Illustrations_Style", "[Style] IN ('storybook','atlas','painted')");
                    table.ForeignKey(
                        name: "FK_MapIllustrations_Maps_MapId",
                        column: x => x.MapId,
                        principalTable: "Maps",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_MapIllustrations_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_MapIllustrations_MapId",
                table: "MapIllustrations",
                column: "MapId");

            migrationBuilder.CreateIndex(
                name: "IX_MapIllustrations_UserId_CreatedAt",
                table: "MapIllustrations",
                columns: new[] { "UserId", "CreatedAt" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "MapIllustrations");
        }
    }
}
