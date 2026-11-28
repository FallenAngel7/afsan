using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Afsan.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class ConnectedLore : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "AttributesJson",
                table: "Places",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "AvatarUrl",
                table: "Places",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ContentJson",
                table: "Places",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Summary",
                table: "Places",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "Summary",
                table: "Factions",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(240)",
                oldMaxLength: 240);

            migrationBuilder.AddColumn<string>(
                name: "AttributesJson",
                table: "Factions",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "AvatarUrl",
                table: "Factions",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ContentJson",
                table: "Factions",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "Summary",
                table: "Characters",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(240)",
                oldMaxLength: 240);

            migrationBuilder.AddColumn<string>(
                name: "AttributesJson",
                table: "Characters",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "AvatarUrl",
                table: "Characters",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ContentJson",
                table: "Characters",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "EntityMentions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    WorldId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    SourceType = table.Column<int>(type: "int", nullable: false),
                    SourceId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TargetType = table.Column<int>(type: "int", nullable: false),
                    TargetId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Snippet = table.Column<string>(type: "nvarchar(128)", maxLength: 128, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_EntityMentions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_EntityMentions_Worlds_WorldId",
                        column: x => x.WorldId,
                        principalTable: "Worlds",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "EntityRelations",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    WorldId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    SourceType = table.Column<int>(type: "int", nullable: false),
                    SourceId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TargetType = table.Column<int>(type: "int", nullable: false),
                    TargetId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    RelationType = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    Label = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    IsBidirectional = table.Column<bool>(type: "bit", nullable: false),
                    Notes = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_EntityRelations", x => x.Id);
                    table.ForeignKey(
                        name: "FK_EntityRelations_Worlds_WorldId",
                        column: x => x.WorldId,
                        principalTable: "Worlds",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_EntityMentions_WorldId_SourceType_SourceId",
                table: "EntityMentions",
                columns: new[] { "WorldId", "SourceType", "SourceId" });

            migrationBuilder.CreateIndex(
                name: "IX_EntityMentions_WorldId_SourceType_SourceId_TargetType_TargetId",
                table: "EntityMentions",
                columns: new[] { "WorldId", "SourceType", "SourceId", "TargetType", "TargetId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_EntityMentions_WorldId_TargetType_TargetId",
                table: "EntityMentions",
                columns: new[] { "WorldId", "TargetType", "TargetId" });

            migrationBuilder.CreateIndex(
                name: "IX_EntityRelations_WorldId_SourceType_SourceId",
                table: "EntityRelations",
                columns: new[] { "WorldId", "SourceType", "SourceId" });

            migrationBuilder.CreateIndex(
                name: "IX_EntityRelations_WorldId_TargetType_TargetId",
                table: "EntityRelations",
                columns: new[] { "WorldId", "TargetType", "TargetId" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "EntityMentions");

            migrationBuilder.DropTable(
                name: "EntityRelations");

            migrationBuilder.DropColumn(
                name: "AttributesJson",
                table: "Places");

            migrationBuilder.DropColumn(
                name: "AvatarUrl",
                table: "Places");

            migrationBuilder.DropColumn(
                name: "ContentJson",
                table: "Places");

            migrationBuilder.DropColumn(
                name: "Summary",
                table: "Places");

            migrationBuilder.DropColumn(
                name: "AttributesJson",
                table: "Factions");

            migrationBuilder.DropColumn(
                name: "AvatarUrl",
                table: "Factions");

            migrationBuilder.DropColumn(
                name: "ContentJson",
                table: "Factions");

            migrationBuilder.DropColumn(
                name: "AttributesJson",
                table: "Characters");

            migrationBuilder.DropColumn(
                name: "AvatarUrl",
                table: "Characters");

            migrationBuilder.DropColumn(
                name: "ContentJson",
                table: "Characters");

            migrationBuilder.AlterColumn<string>(
                name: "Summary",
                table: "Factions",
                type: "nvarchar(240)",
                maxLength: 240,
                nullable: false,
                defaultValue: "",
                oldClrType: typeof(string),
                oldType: "nvarchar(500)",
                oldMaxLength: 500,
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "Summary",
                table: "Characters",
                type: "nvarchar(240)",
                maxLength: 240,
                nullable: false,
                defaultValue: "",
                oldClrType: typeof(string),
                oldType: "nvarchar(500)",
                oldMaxLength: 500,
                oldNullable: true);
        }
    }
}
