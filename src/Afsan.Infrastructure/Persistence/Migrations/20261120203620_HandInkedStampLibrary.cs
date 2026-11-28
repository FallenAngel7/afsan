using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace Afsan.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class HandInkedStampLibrary : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.InsertData(
                table: "Assets",
                columns: new[] { "Id", "Category", "DefaultScale", "IsPremium", "NameFa", "PackId", "SvgUrl" },
                values: new object[,]
                {
                    { new Guid("30000000-0000-0000-0000-000000000057"), "hand-inked", 1.0, false, "طاق سنگی", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/hand-inked/ink-arch.png" },
                    { new Guid("30000000-0000-0000-0000-000000000058"), "hand-inked", 1.0, false, "برج نگهبانی", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/hand-inked/ink-watchtower.png" },
                    { new Guid("30000000-0000-0000-0000-000000000059"), "hand-inked", 1.0, false, "زیارتگاه گنبدی", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/hand-inked/ink-shrine.png" },
                    { new Guid("30000000-0000-0000-0000-000000000060"), "hand-inked", 1.0, false, "پل قوسی", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/hand-inked/ink-bridge.png" },
                    { new Guid("30000000-0000-0000-0000-000000000061"), "hand-inked", 1.0, false, "چادرهای کوچ", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/hand-inked/ink-camp.png" },
                    { new Guid("30000000-0000-0000-0000-000000000062"), "hand-inked", 1.0, false, "آسیاب کنار رود", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/hand-inked/ink-mill.png" },
                    { new Guid("30000000-0000-0000-0000-000000000063"), "hand-inked", 1.0, false, "اسکلهٔ کوچک", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/hand-inked/ink-port.png" },
                    { new Guid("30000000-0000-0000-0000-000000000064"), "hand-inked", 1.0, false, "فانوس ساحلی", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/hand-inked/ink-lighthouse.png" },
                    { new Guid("30000000-0000-0000-0000-000000000065"), "hand-inked", 1.0, false, "دروازهٔ سنگی", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/hand-inked/ink-gate.png" },
                    { new Guid("30000000-0000-0000-0000-000000000066"), "hand-inked", 1.0, false, "قایق بادبانی", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/hand-inked/ink-sailboat.png" },
                    { new Guid("30000000-0000-0000-0000-000000000067"), "hand-inked", 1.0, false, "کاج‌های کوهستان", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/hand-inked/ink-pines.png" },
                    { new Guid("30000000-0000-0000-0000-000000000068"), "hand-inked", 1.0, false, "بلوط پیر", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/hand-inked/ink-oak.png" },
                    { new Guid("30000000-0000-0000-0000-000000000069"), "hand-inked", 1.0, false, "نخلستان کوچک", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/hand-inked/ink-palms.png" },
                    { new Guid("30000000-0000-0000-0000-000000000070"), "hand-inked", 1.0, false, "سنگ‌های ایستاده", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/hand-inked/ink-megalith.png" },
                    { new Guid("30000000-0000-0000-0000-000000000071"), "hand-inked", 1.0, false, "قلهٔ برفی", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/hand-inked/ink-peak.png" },
                    { new Guid("30000000-0000-0000-0000-000000000072"), "hand-inked", 1.0, false, "آبشار صخره‌ای", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/hand-inked/ink-falls.png" },
                    { new Guid("30000000-0000-0000-0000-000000000073"), "hand-inked", 1.0, false, "خوشهٔ بلور", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/hand-inked/ink-crystals.png" },
                    { new Guid("30000000-0000-0000-0000-000000000074"), "hand-inked", 1.0, false, "صخرهٔ لایه‌لایه", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/hand-inked/ink-cliff.png" },
                    { new Guid("30000000-0000-0000-0000-000000000075"), "hand-inked", 1.0, false, "نهنگ آبی", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/hand-inked/ink-whale.png" },
                    { new Guid("30000000-0000-0000-0000-000000000076"), "hand-inked", 1.0, false, "گل قطب‌نما", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/hand-inked/ink-compass.png" }
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000057"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000058"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000059"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000060"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000061"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000062"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000063"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000064"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000065"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000066"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000067"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000068"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000069"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000070"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000071"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000072"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000073"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000074"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000075"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000076"));
        }
    }
}
