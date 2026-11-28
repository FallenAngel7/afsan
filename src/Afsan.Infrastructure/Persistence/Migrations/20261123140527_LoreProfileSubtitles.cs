using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Afsan.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class LoreProfileSubtitles : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Subtitle",
                table: "Factions",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Subtitle",
                table: "Characters",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            // Earlier forms saved the character role and group purpose in Summary.
            migrationBuilder.Sql("""
                EXEC(N'UPDATE [Characters] SET [Subtitle] = [Summary] WHERE [Summary] IS NOT NULL');
                EXEC(N'UPDATE [Factions] SET [Subtitle] = [Summary] WHERE [Summary] IS NOT NULL');
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Subtitle",
                table: "Factions");

            migrationBuilder.DropColumn(
                name: "Subtitle",
                table: "Characters");
        }
    }
}
