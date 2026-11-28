using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Afsan.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class TreasureChronicleStyles : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_Illustrations_Style",
                table: "MapIllustrations");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Illustrations_Style",
                table: "MapIllustrations",
                sql: "[Style] IN ('storybook','atlas','painted','treasure','chronicle')");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_Illustrations_Style",
                table: "MapIllustrations");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Illustrations_Style",
                table: "MapIllustrations",
                sql: "[Style] IN ('storybook','atlas','painted')");
        }
    }
}
