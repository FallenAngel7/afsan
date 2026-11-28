using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Afsan.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class addNewEntities2 : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "MapRoutes",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    WorldId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    MapId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    EntityType = table.Column<int>(type: "int", nullable: true),
                    EntityId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    StoryId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    Color = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                    StrokeStyle = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: false),
                    StartSortOrder = table.Column<double>(type: "float", nullable: true),
                    EndSortOrder = table.Column<double>(type: "float", nullable: true),
                    PointsJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Notes = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    IsActive = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MapRoutes", x => x.Id);
                    table.CheckConstraint("CK_MapRoutes_Entity", "([EntityType] IS NULL AND [EntityId] IS NULL) OR ([EntityType] IN (2, 3) AND [EntityId] IS NOT NULL)");
                    table.CheckConstraint("CK_MapRoutes_PointsJson", "ISJSON([PointsJson]) = 1");
                    table.CheckConstraint("CK_MapRoutes_StrokeStyle", "[StrokeStyle] IN ('solid','dashed','dotted')");
                    table.ForeignKey(
                        name: "FK_MapRoutes_Maps_MapId",
                        column: x => x.MapId,
                        principalTable: "Maps",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_MapRoutes_Stories_StoryId",
                        column: x => x.StoryId,
                        principalTable: "Stories",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_MapRoutes_Worlds_WorldId",
                        column: x => x.WorldId,
                        principalTable: "Worlds",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "MapStoryPins",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    WorldId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    MapId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PinType = table.Column<int>(type: "int", nullable: false),
                    TargetId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    X = table.Column<double>(type: "float", nullable: false),
                    Y = table.Column<double>(type: "float", nullable: false),
                    Color = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: true),
                    IsActive = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MapStoryPins", x => x.Id);
                    table.CheckConstraint("CK_MapStoryPins_PinType", "[PinType] IN (5, 6)");
                    table.ForeignKey(
                        name: "FK_MapStoryPins_Maps_MapId",
                        column: x => x.MapId,
                        principalTable: "Maps",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_MapStoryPins_Worlds_WorldId",
                        column: x => x.WorldId,
                        principalTable: "Worlds",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_MapRoutes_MapId",
                table: "MapRoutes",
                column: "MapId");

            migrationBuilder.CreateIndex(
                name: "IX_MapRoutes_StoryId",
                table: "MapRoutes",
                column: "StoryId");

            migrationBuilder.CreateIndex(
                name: "IX_MapRoutes_WorldId_IsActive",
                table: "MapRoutes",
                columns: new[] { "WorldId", "IsActive" });

            migrationBuilder.CreateIndex(
                name: "IX_MapStoryPins_MapId_PinType_TargetId",
                table: "MapStoryPins",
                columns: new[] { "MapId", "PinType", "TargetId" });

            migrationBuilder.CreateIndex(
                name: "IX_MapStoryPins_WorldId_IsActive",
                table: "MapStoryPins",
                columns: new[] { "WorldId", "IsActive" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "MapRoutes");

            migrationBuilder.DropTable(
                name: "MapStoryPins");
        }
    }
}
