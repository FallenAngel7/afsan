using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace Afsan.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class IllustratedStampLibrary : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.UpdateData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000001"),
                columns: new[] { "Category", "NameFa" },
                values: new object[] { "civilization", "دژ" });

            migrationBuilder.UpdateData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000002"),
                column: "Category",
                value: "civilization");

            migrationBuilder.UpdateData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000003"),
                column: "Category",
                value: "civilization");

            migrationBuilder.UpdateData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000005"),
                column: "Category",
                value: "nature");

            migrationBuilder.UpdateData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000006"),
                column: "Category",
                value: "nature");

            migrationBuilder.UpdateData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000007"),
                columns: new[] { "Category", "NameFa" },
                values: new object[] { "cartography", "کشتی بادبانی" });

            migrationBuilder.UpdateData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000008"),
                columns: new[] { "Category", "NameFa" },
                values: new object[] { "cartography", "قطب‌نمای آراسته" });

            migrationBuilder.UpdateData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000009"),
                columns: new[] { "Category", "NameFa" },
                values: new object[] { "cartography", "مار دریایی" });

            migrationBuilder.UpdateData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000010"),
                columns: new[] { "Category", "NameFa" },
                values: new object[] { "cartography", "نشان نقشه" });

            migrationBuilder.InsertData(
                table: "Assets",
                columns: new[] { "Id", "Category", "DefaultScale", "IsPremium", "NameFa", "PackId", "SvgUrl" },
                values: new object[,]
                {
                    { new Guid("30000000-0000-0000-0000-000000000011"), "terrain", 1.0, false, "قلهٔ بلند", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/peak.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000012"), "terrain", 1.0, false, "رشته‌کوه برفی", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/snow-range.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000013"), "terrain", 1.0, false, "صخره‌های دندانه‌دار", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/crags.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000014"), "terrain", 1.0, false, "تپه‌های غلتان", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/hills.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000015"), "terrain", 1.0, false, "آتشفشان", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/volcano.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000016"), "terrain", 1.0, false, "فلات صخره‌ای", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/mesa.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000017"), "terrain", 1.0, false, "پرتگاه", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/cliff.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000018"), "nature", 1.0, false, "بیشهٔ کاج", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/pine-cluster.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000019"), "nature", 1.0, false, "جنگل پهن‌برگ", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/broadleaf-forest.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000020"), "nature", 1.0, false, "درختان خشکیده", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/dead-trees.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000021"), "nature", 1.0, false, "واحهٔ نخل", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/oasis.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000022"), "nature", 1.0, false, "مرداب", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/marsh.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000023"), "nature", 1.0, false, "نی‌زار", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/reeds.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000024"), "civilization", 1.0, false, "پایتخت حصاردار", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/capital.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000025"), "civilization", 1.0, false, "برج دیده‌بانی", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/watchtower.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000026"), "civilization", 1.0, false, "ویرانهٔ باستانی", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/ruins.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000027"), "civilization", 1.0, false, "پل سنگی", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/bridge.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000028"), "civilization", 1.0, false, "فانوس دریایی", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/lighthouse.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000029"), "civilization", 1.0, false, "اردوی کوچ‌نشینان", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/nomad-camp.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000030"), "civilization", 1.0, false, "آسیاب بادی", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/windmill.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000031"), "civilization", 1.0, false, "نیایشگاه", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/shrine.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000032"), "cartography", 1.0, false, "قطب‌نمای ساده", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/simple-compass.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000033"), "cartography", 1.0, false, "موج دریا", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/wave-lines.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000034"), "cartography", 1.0, false, "کتیبهٔ طوماری", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/scroll-banner.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000035"), "cartography", 1.0, false, "نهنگ", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/whale.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000036"), "cartography", 1.0, false, "لنگر", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/anchor.svg" }
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000011"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000012"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000013"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000014"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000015"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000016"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000017"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000018"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000019"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000020"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000021"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000022"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000023"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000024"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000025"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000026"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000027"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000028"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000029"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000030"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000031"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000032"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000033"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000034"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000035"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000036"));

            migrationBuilder.UpdateData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000001"),
                columns: new[] { "Category", "NameFa" },
                values: new object[] { "settlement", "قلعه" });

            migrationBuilder.UpdateData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000002"),
                column: "Category",
                value: "settlement");

            migrationBuilder.UpdateData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000003"),
                column: "Category",
                value: "settlement");

            migrationBuilder.UpdateData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000005"),
                column: "Category",
                value: "terrain");

            migrationBuilder.UpdateData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000006"),
                column: "Category",
                value: "terrain");

            migrationBuilder.UpdateData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000007"),
                columns: new[] { "Category", "NameFa" },
                values: new object[] { "decoration", "کشتی" });

            migrationBuilder.UpdateData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000008"),
                columns: new[] { "Category", "NameFa" },
                values: new object[] { "decoration", "قطب‌نما" });

            migrationBuilder.UpdateData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000009"),
                columns: new[] { "Category", "NameFa" },
                values: new object[] { "decoration", "هیولای دریا" });

            migrationBuilder.UpdateData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000010"),
                columns: new[] { "Category", "NameFa" },
                values: new object[] { "marker", "نشان" });
        }
    }
}
