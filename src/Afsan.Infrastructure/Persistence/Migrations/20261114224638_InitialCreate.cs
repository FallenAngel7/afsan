using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace Afsan.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class InitialCreate : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "AssetPacks",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    NameFa = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    IsPremium = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AssetPacks", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "SubscriptionPlans",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    NameFa = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    PriceToman = table.Column<decimal>(type: "decimal(18,0)", precision: 18, scale: 0, nullable: false),
                    MaxMaps = table.Column<int>(type: "int", nullable: false),
                    MaxExportResolution = table.Column<int>(type: "int", nullable: false),
                    AllowCommercialUse = table.Column<bool>(type: "bit", nullable: false),
                    AllowGridExport = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SubscriptionPlans", x => x.Id);
                    table.CheckConstraint("CK_Plans_Limits", "[PriceToman] >= 0 AND [MaxMaps] > 0 AND [MaxExportResolution] > 0");
                });

            migrationBuilder.CreateTable(
                name: "Users",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Email = table.Column<string>(type: "nvarchar(320)", maxLength: 320, nullable: true),
                    Phone = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: true),
                    DisplayName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    PasswordHash = table.Column<string>(type: "nvarchar(1024)", maxLength: 1024, nullable: false),
                    Role = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Users", x => x.Id);
                    table.CheckConstraint("CK_Users_Contact", "[Email] IS NOT NULL OR [Phone] IS NOT NULL");
                });

            migrationBuilder.CreateTable(
                name: "Assets",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PackId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    NameFa = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    Category = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    SvgUrl = table.Column<string>(type: "nvarchar(2048)", maxLength: 2048, nullable: false),
                    IsPremium = table.Column<bool>(type: "bit", nullable: false),
                    DefaultScale = table.Column<double>(type: "float", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Assets", x => x.Id);
                    table.CheckConstraint("CK_Assets_Scale", "[DefaultScale] > 0");
                    table.ForeignKey(
                        name: "FK_Assets_AssetPacks_PackId",
                        column: x => x.PackId,
                        principalTable: "AssetPacks",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "Maps",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    Title = table.Column<string>(type: "nvarchar(240)", maxLength: 240, nullable: false),
                    MapJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    ThumbnailUrl = table.Column<string>(type: "nvarchar(2048)", maxLength: 2048, nullable: true),
                    Width = table.Column<int>(type: "int", nullable: false),
                    Height = table.Column<int>(type: "int", nullable: false),
                    IsTemplate = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Maps", x => x.Id);
                    table.CheckConstraint("CK_Maps_Dimensions", "[Width] > 0 AND [Height] > 0");
                    table.CheckConstraint("CK_Maps_Json", "ISJSON([MapJson]) = 1");
                    table.CheckConstraint("CK_Maps_Owner", "[IsTemplate] = 1 OR [UserId] IS NOT NULL");
                    table.ForeignKey(
                        name: "FK_Maps_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "UserSubscriptions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PlanId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    StartsAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    EndsAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Status = table.Column<string>(type: "nvarchar(24)", maxLength: 24, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_UserSubscriptions", x => x.Id);
                    table.CheckConstraint("CK_Subscriptions_Dates", "[EndsAt] > [StartsAt]");
                    table.CheckConstraint("CK_Subscriptions_Status", "[Status] IN ('Active','Expired','Cancelled','Pending')");
                    table.ForeignKey(
                        name: "FK_UserSubscriptions_SubscriptionPlans_PlanId",
                        column: x => x.PlanId,
                        principalTable: "SubscriptionPlans",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_UserSubscriptions_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "ExportLogs",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    MapId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Format = table.Column<string>(type: "nvarchar(8)", maxLength: 8, nullable: false),
                    Resolution = table.Column<int>(type: "int", nullable: false),
                    ExportedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ExportLogs", x => x.Id);
                    table.CheckConstraint("CK_Exports_Format", "[Format] IN ('PNG','JPG','PDF') AND [Resolution] > 0");
                    table.ForeignKey(
                        name: "FK_ExportLogs_Maps_MapId",
                        column: x => x.MapId,
                        principalTable: "Maps",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ExportLogs_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.InsertData(
                table: "AssetPacks",
                columns: new[] { "Id", "IsPremium", "NameFa" },
                values: new object[] { new Guid("20000000-0000-0000-0000-000000000001"), false, "گنجینهٔ آغاز جهان" });

            migrationBuilder.InsertData(
                table: "Maps",
                columns: new[] { "Id", "CreatedAt", "Height", "IsTemplate", "MapJson", "ThumbnailUrl", "Title", "UpdatedAt", "UserId", "Width" },
                values: new object[] { new Guid("40000000-0000-0000-0000-000000000001"), new DateTimeOffset(new DateTime(2026, 1, 1, 0, 0, 0, 0, DateTimeKind.Unspecified), new TimeSpan(0, 0, 0, 0, 0)), 720, true, "{\r\n  \"schemaVersion\": 1,\r\n  \"width\": 1200,\r\n  \"height\": 720,\r\n  \"title\": \"مجمع‌الجزایر بادهای شرقی\",\r\n  \"layers\": [\r\n    {\r\n      \"id\": \"ocean\",\r\n      \"visible\": true,\r\n      \"locked\": false,\r\n      \"opacity\": 1\r\n    },\r\n    {\r\n      \"id\": \"land\",\r\n      \"visible\": true,\r\n      \"locked\": false,\r\n      \"opacity\": 1\r\n    },\r\n    {\r\n      \"id\": \"biomes\",\r\n      \"visible\": true,\r\n      \"locked\": false,\r\n      \"opacity\": 1\r\n    },\r\n    {\r\n      \"id\": \"paths\",\r\n      \"visible\": true,\r\n      \"locked\": false,\r\n      \"opacity\": 1\r\n    },\r\n    {\r\n      \"id\": \"stamps\",\r\n      \"visible\": true,\r\n      \"locked\": false,\r\n      \"opacity\": 1\r\n    },\r\n    {\r\n      \"id\": \"labels\",\r\n      \"visible\": true,\r\n      \"locked\": false,\r\n      \"opacity\": 1\r\n    }\r\n  ],\r\n  \"ocean\": {\r\n    \"colors\": [\r\n      \"#163952\",\r\n      \"#286783\"\r\n    ],\r\n    \"texture\": \"waves\"\r\n  },\r\n  \"landmasses\": [\r\n    {\r\n      \"id\": \"east\",\r\n      \"points\": [\r\n        610,\r\n        160,\r\n        730,\r\n        105,\r\n        880,\r\n        160,\r\n        940,\r\n        300,\r\n        900,\r\n        420,\r\n        780,\r\n        470,\r\n        670,\r\n        380,\r\n        580,\r\n        290\r\n      ],\r\n      \"biome\": \"grassland\"\r\n    },\r\n    {\r\n      \"id\": \"west\",\r\n      \"points\": [\r\n        180,\r\n        340,\r\n        270,\r\n        240,\r\n        400,\r\n        270,\r\n        470,\r\n        390,\r\n        420,\r\n        530,\r\n        270,\r\n        560,\r\n        160,\r\n        470\r\n      ],\r\n      \"biome\": \"desert\"\r\n    }\r\n  ],\r\n  \"coastStyle\": {\r\n    \"shallowsColor\": \"#65c9c3\",\r\n    \"shallowsWidth\": 20,\r\n    \"foamColor\": \"#e4edcf\",\r\n    \"foamWidth\": 4,\r\n    \"cliffColor\": \"#716044\",\r\n    \"shadowOffsetY\": 12,\r\n    \"shadowBlur\": 10\r\n  },\r\n  \"biomes\": [\r\n    {\r\n      \"id\": \"forest-floor\",\r\n      \"landmassId\": \"east\",\r\n      \"kind\": \"forest\",\r\n      \"points\": [\r\n        680,\r\n        280,\r\n        810,\r\n        280,\r\n        810,\r\n        360,\r\n        680,\r\n        360\r\n      ],\r\n      \"opacity\": 0.45\r\n    }\r\n  ],\r\n  \"paths\": [\r\n    {\r\n      \"id\": \"river\",\r\n      \"kind\": \"river\",\r\n      \"points\": [\r\n        770,\r\n        210,\r\n        800,\r\n        250,\r\n        760,\r\n        300,\r\n        810,\r\n        360,\r\n        870,\r\n        420\r\n      ],\r\n      \"tension\": 0.5,\r\n      \"width\": 9,\r\n      \"highlight\": \"#b4e5ed\"\r\n    },\r\n    {\r\n      \"id\": \"trade\",\r\n      \"kind\": \"trade\",\r\n      \"points\": [\r\n        850,\r\n        440,\r\n        680,\r\n        560,\r\n        510,\r\n        570,\r\n        400,\r\n        500\r\n      ],\r\n      \"tension\": 0.4,\r\n      \"width\": 3,\r\n      \"dash\": [\r\n        10,\r\n        8\r\n      ]\r\n    }\r\n  ],\r\n  \"stamps\": [\r\n    {\r\n      \"id\": \"m0\",\r\n      \"assetId\": \"mountain\",\r\n      \"x\": 660,\r\n      \"y\": 175,\r\n      \"scale\": 1.1,\r\n      \"rotation\": 0\r\n    },\r\n    {\r\n      \"id\": \"m1\",\r\n      \"assetId\": \"mountain\",\r\n      \"x\": 705,\r\n      \"y\": 195,\r\n      \"scale\": 1.1,\r\n      \"rotation\": 0\r\n    },\r\n    {\r\n      \"id\": \"m2\",\r\n      \"assetId\": \"mountain\",\r\n      \"x\": 750,\r\n      \"y\": 175,\r\n      \"scale\": 1.1,\r\n      \"rotation\": 0\r\n    },\r\n    {\r\n      \"id\": \"m3\",\r\n      \"assetId\": \"mountain\",\r\n      \"x\": 795,\r\n      \"y\": 195,\r\n      \"scale\": 1.1,\r\n      \"rotation\": 0\r\n    },\r\n    {\r\n      \"id\": \"m4\",\r\n      \"assetId\": \"mountain\",\r\n      \"x\": 840,\r\n      \"y\": 175,\r\n      \"scale\": 1.1,\r\n      \"rotation\": 0\r\n    },\r\n    {\r\n      \"id\": \"t0\",\r\n      \"assetId\": \"pine\",\r\n      \"x\": 660,\r\n      \"y\": 290,\r\n      \"scale\": 0.8,\r\n      \"rotation\": 0\r\n    },\r\n    {\r\n      \"id\": \"t1\",\r\n      \"assetId\": \"pine\",\r\n      \"x\": 690,\r\n      \"y\": 290,\r\n      \"scale\": 0.8,\r\n      \"rotation\": 3\r\n    },\r\n    {\r\n      \"id\": \"t2\",\r\n      \"assetId\": \"pine\",\r\n      \"x\": 720,\r\n      \"y\": 290,\r\n      \"scale\": 0.8,\r\n      \"rotation\": 6\r\n    },\r\n    {\r\n      \"id\": \"t3\",\r\n      \"assetId\": \"pine\",\r\n      \"x\": 750,\r\n      \"y\": 290,\r\n      \"scale\": 0.8,\r\n      \"rotation\": 0\r\n    },\r\n    {\r\n      \"id\": \"t4\",\r\n      \"assetId\": \"pine\",\r\n      \"x\": 780,\r\n      \"y\": 290,\r\n      \"scale\": 0.8,\r\n      \"rotation\": 3\r\n    },\r\n    {\r\n      \"id\": \"t5\",\r\n      \"assetId\": \"pine\",\r\n      \"x\": 660,\r\n      \"y\": 320,\r\n      \"scale\": 0.8,\r\n      \"rotation\": 6\r\n    },\r\n    {\r\n      \"id\": \"t6\",\r\n      \"assetId\": \"pine\",\r\n      \"x\": 690,\r\n      \"y\": 320,\r\n      \"scale\": 0.8,\r\n      \"rotation\": 0\r\n    },\r\n    {\r\n      \"id\": \"t7\",\r\n      \"assetId\": \"pine\",\r\n      \"x\": 720,\r\n      \"y\": 320,\r\n      \"scale\": 0.8,\r\n      \"rotation\": 3\r\n    },\r\n    {\r\n      \"id\": \"t8\",\r\n      \"assetId\": \"pine\",\r\n      \"x\": 750,\r\n      \"y\": 320,\r\n      \"scale\": 0.8,\r\n      \"rotation\": 6\r\n    },\r\n    {\r\n      \"id\": \"t9\",\r\n      \"assetId\": \"pine\",\r\n      \"x\": 780,\r\n      \"y\": 320,\r\n      \"scale\": 0.8,\r\n      \"rotation\": 0\r\n    },\r\n    {\r\n      \"id\": \"t10\",\r\n      \"assetId\": \"pine\",\r\n      \"x\": 660,\r\n      \"y\": 350,\r\n      \"scale\": 0.8,\r\n      \"rotation\": 3\r\n    },\r\n    {\r\n      \"id\": \"t11\",\r\n      \"assetId\": \"pine\",\r\n      \"x\": 690,\r\n      \"y\": 350,\r\n      \"scale\": 0.8,\r\n      \"rotation\": 6\r\n    },\r\n    {\r\n      \"id\": \"t12\",\r\n      \"assetId\": \"pine\",\r\n      \"x\": 720,\r\n      \"y\": 350,\r\n      \"scale\": 0.8,\r\n      \"rotation\": 0\r\n    },\r\n    {\r\n      \"id\": \"t13\",\r\n      \"assetId\": \"pine\",\r\n      \"x\": 750,\r\n      \"y\": 350,\r\n      \"scale\": 0.8,\r\n      \"rotation\": 3\r\n    },\r\n    {\r\n      \"id\": \"t14\",\r\n      \"assetId\": \"pine\",\r\n      \"x\": 780,\r\n      \"y\": 350,\r\n      \"scale\": 0.8,\r\n      \"rotation\": 6\r\n    },\r\n    {\r\n      \"id\": \"capital\",\r\n      \"assetId\": \"castle\",\r\n      \"x\": 810,\r\n      \"y\": 340,\r\n      \"scale\": 1.3,\r\n      \"rotation\": 0\r\n    },\r\n    {\r\n      \"id\": \"harbor\",\r\n      \"assetId\": \"port\",\r\n      \"x\": 850,\r\n      \"y\": 410,\r\n      \"scale\": 1,\r\n      \"rotation\": 0\r\n    },\r\n    {\r\n      \"id\": \"rose\",\r\n      \"assetId\": \"compass\",\r\n      \"x\": 1050,\r\n      \"y\": 100,\r\n      \"scale\": 1.4,\r\n      \"rotation\": 0\r\n    }\r\n  ],\r\n  \"labels\": [\r\n    {\r\n      \"id\": \"label0\",\r\n      \"text\": \"بادهای شرقی\",\r\n      \"x\": 760,\r\n      \"y\": 100,\r\n      \"fontSize\": 34,\r\n      \"fontFamily\": \"Lalezar\",\r\n      \"direction\": \"rtl\",\r\n      \"curved\": true,\r\n      \"fill\": \"#f5edce\",\r\n      \"halo\": \"#374c45\"\r\n    },\r\n    {\r\n      \"id\": \"label1\",\r\n      \"text\": \"رشته‌کوه سپید\",\r\n      \"x\": 750,\r\n      \"y\": 170,\r\n      \"fontSize\": 24,\r\n      \"fontFamily\": \"Lalezar\",\r\n      \"direction\": \"rtl\",\r\n      \"curved\": true,\r\n      \"fill\": \"#f5edce\",\r\n      \"halo\": \"#374c45\"\r\n    },\r\n    {\r\n      \"id\": \"label2\",\r\n      \"text\": \"جنگل زمرد\",\r\n      \"x\": 740,\r\n      \"y\": 325,\r\n      \"fontSize\": 24,\r\n      \"fontFamily\": \"Lalezar\",\r\n      \"direction\": \"rtl\",\r\n      \"curved\": false,\r\n      \"fill\": \"#f5edce\",\r\n      \"halo\": \"#374c45\"\r\n    },\r\n    {\r\n      \"id\": \"label3\",\r\n      \"text\": \"دژ آفتاب\",\r\n      \"x\": 845,\r\n      \"y\": 365,\r\n      \"fontSize\": 24,\r\n      \"fontFamily\": \"Lalezar\",\r\n      \"direction\": \"rtl\",\r\n      \"curved\": false,\r\n      \"fill\": \"#f5edce\",\r\n      \"halo\": \"#374c45\"\r\n    },\r\n    {\r\n      \"id\": \"label4\",\r\n      \"text\": \"بندر مهتاب\",\r\n      \"x\": 900,\r\n      \"y\": 450,\r\n      \"fontSize\": 22,\r\n      \"fontFamily\": \"Lalezar\",\r\n      \"direction\": \"rtl\",\r\n      \"curved\": false,\r\n      \"fill\": \"#f5edce\",\r\n      \"halo\": \"#374c45\"\r\n    },\r\n    {\r\n      \"id\": \"label5\",\r\n      \"text\": \"جزیرهٔ کهربا\",\r\n      \"x\": 310,\r\n      \"y\": 430,\r\n      \"fontSize\": 30,\r\n      \"fontFamily\": \"Lalezar\",\r\n      \"direction\": \"rtl\",\r\n      \"curved\": true,\r\n      \"fill\": \"#f5edce\",\r\n      \"halo\": \"#374c45\"\r\n    }\r\n  ]\r\n}", null, "مجمع‌الجزایر بادهای شرقی", new DateTimeOffset(new DateTime(2026, 1, 1, 0, 0, 0, 0, DateTimeKind.Unspecified), new TimeSpan(0, 0, 0, 0, 0)), null, 1200 });

            migrationBuilder.InsertData(
                table: "SubscriptionPlans",
                columns: new[] { "Id", "AllowCommercialUse", "AllowGridExport", "MaxExportResolution", "MaxMaps", "NameFa", "PriceToman" },
                values: new object[,]
                {
                    { new Guid("10000000-0000-0000-0000-000000000001"), false, false, 2048, 3, "رایگان", 0m },
                    { new Guid("10000000-0000-0000-0000-000000000002"), true, true, 4096, 30, "داستان‌نویس", 199000m },
                    { new Guid("10000000-0000-0000-0000-000000000003"), true, true, 8192, 200, "جهان‌ساز", 499000m }
                });

            migrationBuilder.InsertData(
                table: "Assets",
                columns: new[] { "Id", "Category", "DefaultScale", "IsPremium", "NameFa", "PackId", "SvgUrl" },
                values: new object[,]
                {
                    { new Guid("30000000-0000-0000-0000-000000000001"), "settlement", 1.0, false, "قلعه", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/castle.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000002"), "settlement", 1.0, false, "روستا", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/village.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000003"), "settlement", 1.0, false, "بندر", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/port.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000004"), "terrain", 1.0, false, "کوهستان", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/mountain.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000005"), "terrain", 1.0, false, "کاج", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/pine.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000006"), "terrain", 1.0, false, "بلوط", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/oak.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000007"), "decoration", 1.0, false, "کشتی", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/ship.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000008"), "decoration", 1.0, false, "قطب‌نما", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/compass.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000009"), "decoration", 1.0, false, "هیولای دریا", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/monster.svg" },
                    { new Guid("30000000-0000-0000-0000-000000000010"), "marker", 1.0, false, "نشان", new Guid("20000000-0000-0000-0000-000000000001"), "/assets/starter/pin.svg" }
                });

            migrationBuilder.CreateIndex(
                name: "IX_Assets_PackId_Category",
                table: "Assets",
                columns: new[] { "PackId", "Category" });

            migrationBuilder.CreateIndex(
                name: "IX_ExportLogs_MapId",
                table: "ExportLogs",
                column: "MapId");

            migrationBuilder.CreateIndex(
                name: "IX_ExportLogs_UserId_ExportedAt",
                table: "ExportLogs",
                columns: new[] { "UserId", "ExportedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_Maps_IsTemplate",
                table: "Maps",
                column: "IsTemplate");

            migrationBuilder.CreateIndex(
                name: "IX_Maps_UserId_UpdatedAt",
                table: "Maps",
                columns: new[] { "UserId", "UpdatedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_Users_Email",
                table: "Users",
                column: "Email",
                unique: true,
                filter: "[Email] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_Users_Phone",
                table: "Users",
                column: "Phone",
                unique: true,
                filter: "[Phone] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_UserSubscriptions_PlanId",
                table: "UserSubscriptions",
                column: "PlanId");

            migrationBuilder.CreateIndex(
                name: "IX_UserSubscriptions_UserId_Status_EndsAt",
                table: "UserSubscriptions",
                columns: new[] { "UserId", "Status", "EndsAt" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "Assets");

            migrationBuilder.DropTable(
                name: "ExportLogs");

            migrationBuilder.DropTable(
                name: "UserSubscriptions");

            migrationBuilder.DropTable(
                name: "AssetPacks");

            migrationBuilder.DropTable(
                name: "Maps");

            migrationBuilder.DropTable(
                name: "SubscriptionPlans");

            migrationBuilder.DropTable(
                name: "Users");
        }
    }
}
