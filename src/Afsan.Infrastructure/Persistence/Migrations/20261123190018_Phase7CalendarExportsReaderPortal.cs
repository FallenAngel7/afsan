using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Afsan.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Phase7CalendarExportsReaderPortal : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "CalendarDay",
                table: "WorldEvents",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "CalendarEraId",
                table: "WorldEvents",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "CalendarMonth",
                table: "WorldEvents",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "CalendarYear",
                table: "WorldEvents",
                type: "int",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "WorldCalendars",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    WorldId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Name = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    ErasJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    MonthsJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    DaysPerWeek = table.Column<int>(type: "int", nullable: false),
                    WeekdaysJson = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    IsActive = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WorldCalendars", x => x.Id);
                    table.CheckConstraint("CK_WorldCalendars_Json", "ISJSON([ErasJson]) = 1 AND ISJSON([MonthsJson]) = 1 AND ([WeekdaysJson] IS NULL OR ISJSON([WeekdaysJson]) = 1) AND [DaysPerWeek] > 0");
                    table.ForeignKey(
                        name: "FK_WorldCalendars_Worlds_WorldId",
                        column: x => x.WorldId,
                        principalTable: "Worlds",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "WorldShareLinks",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    WorldId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Slug = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    Title = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    AccessMode = table.Column<string>(type: "nvarchar(16)", maxLength: 16, nullable: false),
                    PasswordHash = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: true),
                    MaxStoryId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    MaxChapterOrder = table.Column<int>(type: "int", nullable: true),
                    MaxTimelineSortOrder = table.Column<double>(type: "float", nullable: true),
                    AllowedSectionsJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WorldShareLinks", x => x.Id);
                    table.CheckConstraint("CK_WorldShareLinks_Access", "([AccessMode] = 'public' AND [PasswordHash] IS NULL) OR ([AccessMode] = 'password' AND [PasswordHash] IS NOT NULL)");
                    table.CheckConstraint("CK_WorldShareLinks_Cutoff", "[MaxChapterOrder] IS NULL OR ([MaxStoryId] IS NOT NULL AND [MaxChapterOrder] >= 0)");
                    table.CheckConstraint("CK_WorldShareLinks_Sections", "ISJSON([AllowedSectionsJson]) = 1");
                    table.ForeignKey(
                        name: "FK_WorldShareLinks_Stories_MaxStoryId",
                        column: x => x.MaxStoryId,
                        principalTable: "Stories",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_WorldShareLinks_Worlds_WorldId",
                        column: x => x.WorldId,
                        principalTable: "Worlds",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.AddCheckConstraint(
                name: "CK_WorldEvents_CalendarDate",
                table: "WorldEvents",
                sql: "([CalendarEraId] IS NULL AND [CalendarYear] IS NULL AND [CalendarMonth] IS NULL AND [CalendarDay] IS NULL) OR ([CalendarEraId] IS NOT NULL AND [CalendarYear] IS NOT NULL AND [CalendarMonth] IS NOT NULL AND [CalendarDay] IS NOT NULL AND [CalendarYear] > 0 AND [CalendarMonth] > 0 AND [CalendarDay] > 0)");

            migrationBuilder.CreateIndex(
                name: "IX_WorldCalendars_WorldId",
                table: "WorldCalendars",
                column: "WorldId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WorldShareLinks_MaxStoryId",
                table: "WorldShareLinks",
                column: "MaxStoryId");

            migrationBuilder.CreateIndex(
                name: "IX_WorldShareLinks_Slug",
                table: "WorldShareLinks",
                column: "Slug",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WorldShareLinks_WorldId_IsActive",
                table: "WorldShareLinks",
                columns: new[] { "WorldId", "IsActive" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "WorldCalendars");

            migrationBuilder.DropTable(
                name: "WorldShareLinks");

            migrationBuilder.DropCheckConstraint(
                name: "CK_WorldEvents_CalendarDate",
                table: "WorldEvents");

            migrationBuilder.DropColumn(
                name: "CalendarDay",
                table: "WorldEvents");

            migrationBuilder.DropColumn(
                name: "CalendarEraId",
                table: "WorldEvents");

            migrationBuilder.DropColumn(
                name: "CalendarMonth",
                table: "WorldEvents");

            migrationBuilder.DropColumn(
                name: "CalendarYear",
                table: "WorldEvents");
        }
    }
}
