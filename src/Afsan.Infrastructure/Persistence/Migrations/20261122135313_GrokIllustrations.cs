using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Afsan.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class GrokIllustrations : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_Illustrations_Provider",
                table: "MapIllustrations");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Illustrations_Provider",
                table: "MapIllustrations",
                sql: "[Provider] IN ('openai','gemini','grok')");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_Illustrations_Provider",
                table: "MapIllustrations");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Illustrations_Provider",
                table: "MapIllustrations",
                sql: "[Provider] IN ('openai','gemini')");
        }
    }
}
