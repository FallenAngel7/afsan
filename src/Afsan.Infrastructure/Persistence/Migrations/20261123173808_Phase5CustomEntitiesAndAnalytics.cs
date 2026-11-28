using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Afsan.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Phase5CustomEntitiesAndAnalytics : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_LoreBoardNodes_Kind",
                table: "LoreBoardNodes");

            migrationBuilder.CreateTable(
                name: "CustomEntityTypes",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    WorldId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Name = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    SingularName = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    Icon = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Color = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                    AttributeSchemaJson = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    SortOrder = table.Column<int>(type: "int", nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CustomEntityTypes", x => x.Id);
                    table.ForeignKey(
                        name: "FK_CustomEntityTypes_Worlds_WorldId",
                        column: x => x.WorldId,
                        principalTable: "Worlds",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "WritingLogs",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    WorldId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Date = table.Column<DateOnly>(type: "date", nullable: false),
                    WordsAdded = table.Column<int>(type: "int", nullable: false),
                    TotalWordCount = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WritingLogs", x => x.Id);
                    table.ForeignKey(
                        name: "FK_WritingLogs_Worlds_WorldId",
                        column: x => x.WorldId,
                        principalTable: "Worlds",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "CustomEntities",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    WorldId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CustomEntityTypeId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Name = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Subtitle = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    Summary = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    ContentJson = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    AvatarUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    AttributesJson = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Notes = table.Column<string>(type: "nvarchar(max)", maxLength: 16000, nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    Version = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CustomEntities", x => x.Id);
                    table.ForeignKey(
                        name: "FK_CustomEntities_CustomEntityTypes_CustomEntityTypeId",
                        column: x => x.CustomEntityTypeId,
                        principalTable: "CustomEntityTypes",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_CustomEntities_Worlds_WorldId",
                        column: x => x.WorldId,
                        principalTable: "Worlds",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.AddCheckConstraint(
                name: "CK_LoreBoardNodes_Kind",
                table: "LoreBoardNodes",
                sql: "([NodeKind] = 1 AND [EntityType] IS NOT NULL AND [EntityType] IN (1, 2, 3, 4, 8) AND [EntityId] IS NOT NULL) OR ([NodeKind] IN (2, 3) AND [EntityType] IS NULL AND [EntityId] IS NULL)");

            migrationBuilder.CreateIndex(
                name: "IX_CustomEntities_CustomEntityTypeId",
                table: "CustomEntities",
                column: "CustomEntityTypeId");

            migrationBuilder.CreateIndex(
                name: "IX_CustomEntities_WorldId_CustomEntityTypeId",
                table: "CustomEntities",
                columns: new[] { "WorldId", "CustomEntityTypeId" });

            migrationBuilder.CreateIndex(
                name: "IX_CustomEntities_WorldId_IsActive",
                table: "CustomEntities",
                columns: new[] { "WorldId", "IsActive" });

            migrationBuilder.CreateIndex(
                name: "IX_CustomEntityTypes_WorldId_IsActive",
                table: "CustomEntityTypes",
                columns: new[] { "WorldId", "IsActive" });

            migrationBuilder.CreateIndex(
                name: "IX_CustomEntityTypes_WorldId_SortOrder",
                table: "CustomEntityTypes",
                columns: new[] { "WorldId", "SortOrder" });

            migrationBuilder.CreateIndex(
                name: "IX_WritingLogs_WorldId_Date",
                table: "WritingLogs",
                columns: new[] { "WorldId", "Date" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "CustomEntities");

            migrationBuilder.DropTable(
                name: "WritingLogs");

            migrationBuilder.DropTable(
                name: "CustomEntityTypes");

            migrationBuilder.DropCheckConstraint(
                name: "CK_LoreBoardNodes_Kind",
                table: "LoreBoardNodes");

            migrationBuilder.AddCheckConstraint(
                name: "CK_LoreBoardNodes_Kind",
                table: "LoreBoardNodes",
                sql: "([NodeKind] = 1 AND [EntityType] IS NOT NULL AND [EntityType] BETWEEN 1 AND 4 AND [EntityId] IS NOT NULL) OR ([NodeKind] IN (2, 3) AND [EntityType] IS NULL AND [EntityId] IS NULL)");
        }
    }
}
