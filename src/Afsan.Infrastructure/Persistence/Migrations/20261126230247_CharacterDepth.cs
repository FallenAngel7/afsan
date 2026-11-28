using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Afsan.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class CharacterDepth : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "HiddenTruth",
                table: "Characters",
                type: "nvarchar(2000)",
                maxLength: 2000,
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "IsArchived",
                table: "Characters",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "PublicMask",
                table: "Characters",
                type: "nvarchar(2000)",
                maxLength: 2000,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Status",
                table: "Characters",
                type: "nvarchar(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "Alive");

            migrationBuilder.AddColumn<string>(
                name: "Tier",
                table: "Characters",
                type: "nvarchar(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "Supporting");

            migrationBuilder.AddColumn<string>(
                name: "TraitsJson",
                table: "Characters",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "VoiceJson",
                table: "Characters",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Characters_WorldId_IsArchived",
                table: "Characters",
                columns: new[] { "WorldId", "IsArchived" });

            migrationBuilder.AddCheckConstraint(
                name: "CK_Characters_Status",
                table: "Characters",
                sql: "[Status] IN ('Alive','Deceased','Missing','Unknown','Retired')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Characters_Tier",
                table: "Characters",
                sql: "[Tier] IN ('Main','Supporting','Minor','Historical')");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Characters_WorldId_IsArchived",
                table: "Characters");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Characters_Status",
                table: "Characters");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Characters_Tier",
                table: "Characters");

            migrationBuilder.DropColumn(
                name: "HiddenTruth",
                table: "Characters");

            migrationBuilder.DropColumn(
                name: "IsArchived",
                table: "Characters");

            migrationBuilder.DropColumn(
                name: "PublicMask",
                table: "Characters");

            migrationBuilder.DropColumn(
                name: "Status",
                table: "Characters");

            migrationBuilder.DropColumn(
                name: "Tier",
                table: "Characters");

            migrationBuilder.DropColumn(
                name: "TraitsJson",
                table: "Characters");

            migrationBuilder.DropColumn(
                name: "VoiceJson",
                table: "Characters");
        }
    }
}
