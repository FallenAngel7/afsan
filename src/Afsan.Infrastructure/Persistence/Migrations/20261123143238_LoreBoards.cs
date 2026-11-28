using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Afsan.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class LoreBoards : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "LoreBoards",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    WorldId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Description = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    ViewportJson = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    IsDefault = table.Column<bool>(type: "bit", nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LoreBoards", x => x.Id);
                    table.CheckConstraint("CK_LoreBoards_Viewport", "[ViewportJson] IS NULL OR ISJSON([ViewportJson]) = 1");
                    table.ForeignKey(
                        name: "FK_LoreBoards_Worlds_WorldId",
                        column: x => x.WorldId,
                        principalTable: "Worlds",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "LoreBoardNodes",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    BoardId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    NodeKind = table.Column<int>(type: "int", nullable: false),
                    EntityType = table.Column<int>(type: "int", nullable: true),
                    EntityId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    X = table.Column<double>(type: "float", nullable: false),
                    Y = table.Column<double>(type: "float", nullable: false),
                    Width = table.Column<double>(type: "float", nullable: true),
                    Height = table.Column<double>(type: "float", nullable: true),
                    Color = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: true),
                    Text = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    IsActive = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LoreBoardNodes", x => x.Id);
                    table.CheckConstraint("CK_LoreBoardNodes_Kind", "([NodeKind] = 1 AND [EntityType] IS NOT NULL AND [EntityType] BETWEEN 1 AND 4 AND [EntityId] IS NOT NULL) OR ([NodeKind] IN (2, 3) AND [EntityType] IS NULL AND [EntityId] IS NULL)");
                    table.ForeignKey(
                        name: "FK_LoreBoardNodes_LoreBoards_BoardId",
                        column: x => x.BoardId,
                        principalTable: "LoreBoards",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_LoreBoardNodes_BoardId_EntityType_EntityId",
                table: "LoreBoardNodes",
                columns: new[] { "BoardId", "EntityType", "EntityId" },
                unique: true,
                filter: "[IsActive] = 1 AND [EntityType] IS NOT NULL AND [EntityId] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_LoreBoardNodes_BoardId_IsActive",
                table: "LoreBoardNodes",
                columns: new[] { "BoardId", "IsActive" });

            migrationBuilder.CreateIndex(
                name: "IX_LoreBoards_ActiveDefault",
                table: "LoreBoards",
                column: "WorldId",
                unique: true,
                filter: "[IsActive] = 1 AND [IsDefault] = 1");

            migrationBuilder.CreateIndex(
                name: "IX_LoreBoards_WorldId",
                table: "LoreBoards",
                column: "WorldId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "LoreBoardNodes");

            migrationBuilder.DropTable(
                name: "LoreBoards");
        }
    }
}
