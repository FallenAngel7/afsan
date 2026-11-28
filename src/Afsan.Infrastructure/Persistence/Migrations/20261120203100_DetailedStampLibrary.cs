using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace Afsan.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class DetailedStampLibrary : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.InsertData(
                table: "Assets",
                columns: new[] { "Id", "Category", "DefaultScale", "IsPremium", "NameFa", "PackId", "SvgUrl" },
                values: new object[,]
                {
                    { new Guid("30000000-0000-0000-0000-000000000037"), "detailed", 1.0, false, "ارگ کوهستان", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/high-citadel.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000038"), "detailed", 1.0, false, "رصدخانهٔ گنبدی", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/domed-observatory.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000039"), "detailed", 1.0, false, "آسیاب آبی", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/river-mill.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000040"), "detailed", 1.0, false, "صومعهٔ پرتگاه", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/cliff-monastery.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000041"), "detailed", 1.0, false, "کاروانسرای شاهی", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/royal-caravanserai.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000042"), "detailed", 1.0, false, "پرستشگاه غرق‌شده", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/sunken-temple.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000043"), "detailed", 1.0, false, "آب‌گذر سنگی", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/stone-aqueduct.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000044"), "detailed", 1.0, false, "بازار بزرگ", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/grand-bazaar.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000045"), "detailed", 1.0, false, "بندر حصاردار", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/fortified-harbor.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000046"), "detailed", 1.0, false, "دروازهٔ دوبرج", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/twin-gate.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000047"), "detailed", 1.0, false, "ویرانه‌های پلکانی", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/terraced-ruins.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000048"), "detailed", 1.0, false, "سنگ‌های برافراشته", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/standing-stones.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000049"), "detailed", 1.0, false, "بلوط کهنسال", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/ancient-oak.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000050"), "detailed", 1.0, false, "درهٔ آبشار", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/waterfall-gorge.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000051"), "detailed", 1.0, false, "غار بلور", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/crystal-cavern.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000052"), "detailed", 1.0, false, "یخچال کوهستانی", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/glacier.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000053"), "detailed", 1.0, false, "نیایشگاه جزیره", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/island-sanctuary.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000054"), "detailed", 1.0, false, "ناوگان بازرگانی", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/merchant-fleet.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000055"), "detailed", 1.0, false, "اژدهای دریا", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/sea-dragon.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000056"), "detailed", 1.0, false, "اسطرلاب حلقوی", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/armillary-sphere.svg" }
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000037"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000038"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000039"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000040"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000041"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000042"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000043"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000044"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000045"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000046"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000047"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000048"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000049"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000050"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000051"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000052"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000053"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000054"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000055"));

            migrationBuilder.DeleteData(
                table: "Assets",
                keyColumn: "Id",
                keyValue: new Guid("30000000-0000-0000-0000-000000000056"));
        }
    }
}
