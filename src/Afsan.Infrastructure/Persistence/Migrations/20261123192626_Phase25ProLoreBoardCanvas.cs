using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Afsan.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Phase25ProLoreBoardCanvas : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_LoreBoardNodes_Kind",
                table: "LoreBoardNodes");

            migrationBuilder.AddColumn<string>(
                name: "BookmarksJson",
                table: "LoreBoards",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "TemplateType",
                table: "LoreBoards",
                type: "nvarchar(32)",
                maxLength: 32,
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "BoundEntityId",
                table: "LoreBoardNodes",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "BoundEntityType",
                table: "LoreBoardNodes",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ConfigJson",
                table: "LoreBoardNodes",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "DisplayMode",
                table: "LoreBoardNodes",
                type: "nvarchar(16)",
                maxLength: 16,
                nullable: false,
                defaultValue: "standard");

            migrationBuilder.AddColumn<string>(
                name: "MediaUrl",
                table: "LoreBoardNodes",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "ParentFrameId",
                table: "LoreBoardNodes",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "TargetBoardId",
                table: "LoreBoardNodes",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Color",
                table: "EntityRelations",
                type: "nvarchar(32)",
                maxLength: 32,
                nullable: true);

            migrationBuilder.AddColumn<double>(
                name: "EndSortOrder",
                table: "EntityRelations",
                type: "float",
                nullable: true);

            migrationBuilder.AddColumn<double>(
                name: "StartSortOrder",
                table: "EntityRelations",
                type: "float",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "StylePreset",
                table: "EntityRelations",
                type: "nvarchar(32)",
                maxLength: 32,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "LoreBoardEdges",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    BoardId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    SourceNodeId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TargetNodeId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Label = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    Color = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: true),
                    StrokeStyle = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: false, defaultValue: "dashed"),
                    IsBidirectional = table.Column<bool>(type: "bit", nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LoreBoardEdges", x => x.Id);
                    table.CheckConstraint("CK_LoreBoardEdges_Stroke", "[StrokeStyle] IN (N'dashed', N'dotted', N'solid')");
                    table.ForeignKey(
                        name: "FK_LoreBoardEdges_LoreBoardNodes_SourceNodeId",
                        column: x => x.SourceNodeId,
                        principalTable: "LoreBoardNodes",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_LoreBoardEdges_LoreBoardNodes_TargetNodeId",
                        column: x => x.TargetNodeId,
                        principalTable: "LoreBoardNodes",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_LoreBoardEdges_LoreBoards_BoardId",
                        column: x => x.BoardId,
                        principalTable: "LoreBoards",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.AddCheckConstraint(
                name: "CK_LoreBoards_Bookmarks",
                table: "LoreBoards",
                sql: "[BookmarksJson] IS NULL OR ISJSON([BookmarksJson]) = 1");

            migrationBuilder.CreateIndex(
                name: "IX_LoreBoardNodes_ParentFrameId",
                table: "LoreBoardNodes",
                column: "ParentFrameId");

            migrationBuilder.CreateIndex(
                name: "IX_LoreBoardNodes_TargetBoardId",
                table: "LoreBoardNodes",
                column: "TargetBoardId");

            migrationBuilder.AddCheckConstraint(
                name: "CK_LoreBoardNodes_Config",
                table: "LoreBoardNodes",
                sql: "[ConfigJson] IS NULL OR ISJSON([ConfigJson]) = 1");

            migrationBuilder.AddCheckConstraint(
                name: "CK_LoreBoardNodes_DisplayMode",
                table: "LoreBoardNodes",
                sql: "[DisplayMode] IN (N'compact', N'standard', N'expanded')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_LoreBoardNodes_Kind",
                table: "LoreBoardNodes",
                sql: "([NodeKind] = 1 AND [EntityType] IS NOT NULL AND [EntityType] IN (1, 2, 3, 4, 5, 6, 8) AND [EntityId] IS NOT NULL AND [TargetBoardId] IS NULL AND [MediaUrl] IS NULL) OR ([NodeKind] = 2 AND [EntityType] IS NULL AND [EntityId] IS NULL AND [TargetBoardId] IS NULL AND [BoundEntityType] IS NULL AND [BoundEntityId] IS NULL AND [MediaUrl] IS NULL) OR ([NodeKind] = 3 AND [EntityType] IS NULL AND [EntityId] IS NULL AND [TargetBoardId] IS NULL AND [MediaUrl] IS NULL AND (([BoundEntityType] IS NULL AND [BoundEntityId] IS NULL) OR ([BoundEntityType] IN (1, 3) AND [BoundEntityId] IS NOT NULL))) OR ([NodeKind] = 4 AND [EntityType] IS NULL AND [EntityId] IS NULL AND [TargetBoardId] IS NOT NULL AND [BoundEntityType] IS NULL AND [BoundEntityId] IS NULL AND [MediaUrl] IS NULL) OR ([NodeKind] = 5 AND [EntityType] IS NULL AND [EntityId] IS NULL AND [TargetBoardId] IS NULL AND [BoundEntityType] IS NULL AND [BoundEntityId] IS NULL AND [MediaUrl] IS NOT NULL) OR ([NodeKind] = 6 AND [EntityType] IS NULL AND [EntityId] IS NULL AND [TargetBoardId] IS NULL AND [BoundEntityType] IS NULL AND [BoundEntityId] IS NULL AND [MediaUrl] IS NULL AND [ConfigJson] IS NOT NULL AND ISJSON([ConfigJson]) = 1)");

            migrationBuilder.CreateIndex(
                name: "IX_LoreBoardEdges_BoardId_IsActive",
                table: "LoreBoardEdges",
                columns: new[] { "BoardId", "IsActive" });

            migrationBuilder.CreateIndex(
                name: "IX_LoreBoardEdges_SourceNodeId",
                table: "LoreBoardEdges",
                column: "SourceNodeId");

            migrationBuilder.CreateIndex(
                name: "IX_LoreBoardEdges_TargetNodeId",
                table: "LoreBoardEdges",
                column: "TargetNodeId");

            migrationBuilder.AddForeignKey(
                name: "FK_LoreBoardNodes_LoreBoardNodes_ParentFrameId",
                table: "LoreBoardNodes",
                column: "ParentFrameId",
                principalTable: "LoreBoardNodes",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_LoreBoardNodes_LoreBoards_TargetBoardId",
                table: "LoreBoardNodes",
                column: "TargetBoardId",
                principalTable: "LoreBoards",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_LoreBoardNodes_LoreBoardNodes_ParentFrameId",
                table: "LoreBoardNodes");

            migrationBuilder.DropForeignKey(
                name: "FK_LoreBoardNodes_LoreBoards_TargetBoardId",
                table: "LoreBoardNodes");

            migrationBuilder.DropTable(
                name: "LoreBoardEdges");

            migrationBuilder.DropCheckConstraint(
                name: "CK_LoreBoards_Bookmarks",
                table: "LoreBoards");

            migrationBuilder.DropIndex(
                name: "IX_LoreBoardNodes_ParentFrameId",
                table: "LoreBoardNodes");

            migrationBuilder.DropIndex(
                name: "IX_LoreBoardNodes_TargetBoardId",
                table: "LoreBoardNodes");

            migrationBuilder.DropCheckConstraint(
                name: "CK_LoreBoardNodes_Config",
                table: "LoreBoardNodes");

            migrationBuilder.DropCheckConstraint(
                name: "CK_LoreBoardNodes_DisplayMode",
                table: "LoreBoardNodes");

            migrationBuilder.DropCheckConstraint(
                name: "CK_LoreBoardNodes_Kind",
                table: "LoreBoardNodes");

            migrationBuilder.DropColumn(
                name: "BookmarksJson",
                table: "LoreBoards");

            migrationBuilder.DropColumn(
                name: "TemplateType",
                table: "LoreBoards");

            migrationBuilder.DropColumn(
                name: "BoundEntityId",
                table: "LoreBoardNodes");

            migrationBuilder.DropColumn(
                name: "BoundEntityType",
                table: "LoreBoardNodes");

            migrationBuilder.DropColumn(
                name: "ConfigJson",
                table: "LoreBoardNodes");

            migrationBuilder.DropColumn(
                name: "DisplayMode",
                table: "LoreBoardNodes");

            migrationBuilder.DropColumn(
                name: "MediaUrl",
                table: "LoreBoardNodes");

            migrationBuilder.DropColumn(
                name: "ParentFrameId",
                table: "LoreBoardNodes");

            migrationBuilder.DropColumn(
                name: "TargetBoardId",
                table: "LoreBoardNodes");

            migrationBuilder.DropColumn(
                name: "Color",
                table: "EntityRelations");

            migrationBuilder.DropColumn(
                name: "EndSortOrder",
                table: "EntityRelations");

            migrationBuilder.DropColumn(
                name: "StartSortOrder",
                table: "EntityRelations");

            migrationBuilder.DropColumn(
                name: "StylePreset",
                table: "EntityRelations");

            migrationBuilder.AddCheckConstraint(
                name: "CK_LoreBoardNodes_Kind",
                table: "LoreBoardNodes",
                sql: "([NodeKind] = 1 AND [EntityType] IS NOT NULL AND [EntityType] IN (1, 2, 3, 4, 8) AND [EntityId] IS NOT NULL) OR ([NodeKind] IN (2, 3) AND [EntityType] IS NULL AND [EntityId] IS NULL)");
        }
    }
}
