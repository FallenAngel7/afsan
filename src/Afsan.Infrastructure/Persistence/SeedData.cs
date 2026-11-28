using Afsan.Domain.Entities;
using Microsoft.EntityFrameworkCore;
namespace Afsan.Infrastructure.Persistence;
internal static class SeedData
{
    internal static void Configure(ModelBuilder b)
    {
        var date = new DateTimeOffset(2026, 1, 1, 0, 0, 0, TimeSpan.Zero);
        b.Entity<SubscriptionPlan>().HasData(new SubscriptionPlan { Id = Guid.Parse("10000000-0000-0000-0000-000000000001"), NameFa = "رایگان", PriceToman = 0, MaxMaps = 3, MaxExportResolution = 2048, AllowCommercialUse = false, AllowGridExport = false });
        b.Entity<SubscriptionPlan>().HasData(new SubscriptionPlan { Id = Guid.Parse("10000000-0000-0000-0000-000000000002"), NameFa = "داستان‌نویس", PriceToman = 199000, MaxMaps = 30, MaxExportResolution = 4096, AllowCommercialUse = true, AllowGridExport = true });
        b.Entity<SubscriptionPlan>().HasData(new SubscriptionPlan { Id = Guid.Parse("10000000-0000-0000-0000-000000000003"), NameFa = "جهان‌ساز", PriceToman = 499000, MaxMaps = 200, MaxExportResolution = 8192, AllowCommercialUse = true, AllowGridExport = true });
        var packId = Guid.Parse("20000000-0000-0000-0000-000000000001");
        b.Entity<AssetPack>().HasData(new AssetPack { Id = packId, NameFa = "گنجینهٔ آغاز جهان", IsPremium = false });
        (string Slug, string Name, string Category)[] stamps =
        [
            ("castle", "دژ", "civilization"),
            ("village", "روستا", "civilization"),
            ("port", "بندر", "civilization"),
            ("mountain", "کوهستان", "terrain"),
            ("pine", "کاج", "nature"),
            ("oak", "بلوط", "nature"),
            ("ship", "کشتی بادبانی", "cartography"),
            ("compass", "قطب‌نمای آراسته", "cartography"),
            ("monster", "مار دریایی", "cartography"),
            ("pin", "نشان نقشه", "cartography"),
            ("peak", "قلهٔ بلند", "terrain"),
            ("snow-range", "رشته‌کوه برفی", "terrain"),
            ("crags", "صخره‌های دندانه‌دار", "terrain"),
            ("hills", "تپه‌های غلتان", "terrain"),
            ("volcano", "آتشفشان", "terrain"),
            ("mesa", "فلات صخره‌ای", "terrain"),
            ("cliff", "پرتگاه", "terrain"),
            ("pine-cluster", "بیشهٔ کاج", "nature"),
            ("broadleaf-forest", "جنگل پهن‌برگ", "nature"),
            ("dead-trees", "درختان خشکیده", "nature"),
            ("oasis", "واحهٔ نخل", "nature"),
            ("marsh", "مرداب", "nature"),
            ("reeds", "نی‌زار", "nature"),
            ("capital", "پایتخت حصاردار", "civilization"),
            ("watchtower", "برج دیده‌بانی", "civilization"),
            ("ruins", "ویرانهٔ باستانی", "civilization"),
            ("bridge", "پل سنگی", "civilization"),
            ("lighthouse", "فانوس دریایی", "civilization"),
            ("nomad-camp", "اردوی کوچ‌نشینان", "civilization"),
            ("windmill", "آسیاب بادی", "civilization"),
            ("shrine", "نیایشگاه", "civilization"),
            ("simple-compass", "قطب‌نمای ساده", "cartography"),
            ("wave-lines", "موج دریا", "cartography"),
            ("scroll-banner", "کتیبهٔ طوماری", "cartography"),
            ("whale", "نهنگ", "cartography"),
            ("anchor", "لنگر", "cartography"),
            ("high-citadel", "ارگ کوهستان", "detailed"),
            ("domed-observatory", "رصدخانهٔ گنبدی", "detailed"),
            ("river-mill", "آسیاب آبی", "detailed"),
            ("cliff-monastery", "صومعهٔ پرتگاه", "detailed"),
            ("royal-caravanserai", "کاروانسرای شاهی", "detailed"),
            ("sunken-temple", "پرستشگاه غرق‌شده", "detailed"),
            ("stone-aqueduct", "آب‌گذر سنگی", "detailed"),
            ("grand-bazaar", "بازار بزرگ", "detailed"),
            ("fortified-harbor", "بندر حصاردار", "detailed"),
            ("twin-gate", "دروازهٔ دوبرج", "detailed"),
            ("terraced-ruins", "ویرانه‌های پلکانی", "detailed"),
            ("standing-stones", "سنگ‌های برافراشته", "detailed"),
            ("ancient-oak", "بلوط کهنسال", "detailed"),
            ("waterfall-gorge", "درهٔ آبشار", "detailed"),
            ("crystal-cavern", "غار بلور", "detailed"),
            ("glacier", "یخچال کوهستانی", "detailed"),
            ("island-sanctuary", "نیایشگاه جزیره", "detailed"),
            ("merchant-fleet", "ناوگان بازرگانی", "detailed"),
            ("sea-dragon", "اژدهای دریا", "detailed"),
            ("armillary-sphere", "اسطرلاب حلقوی", "detailed"),
            ("ink-arch", "طاق سنگی", "hand-inked"),
            ("ink-watchtower", "برج نگهبانی", "hand-inked"),
            ("ink-shrine", "زیارتگاه گنبدی", "hand-inked"),
            ("ink-bridge", "پل قوسی", "hand-inked"),
            ("ink-camp", "چادرهای کوچ", "hand-inked"),
            ("ink-mill", "آسیاب کنار رود", "hand-inked"),
            ("ink-port", "اسکلهٔ کوچک", "hand-inked"),
            ("ink-lighthouse", "فانوس ساحلی", "hand-inked"),
            ("ink-gate", "دروازهٔ سنگی", "hand-inked"),
            ("ink-sailboat", "قایق بادبانی", "hand-inked"),
            ("ink-pines", "کاج‌های کوهستان", "hand-inked"),
            ("ink-oak", "بلوط پیر", "hand-inked"),
            ("ink-palms", "نخلستان کوچک", "hand-inked"),
            ("ink-megalith", "سنگ‌های ایستاده", "hand-inked"),
            ("ink-peak", "قلهٔ برفی", "hand-inked"),
            ("ink-falls", "آبشار صخره‌ای", "hand-inked"),
            ("ink-crystals", "خوشهٔ بلور", "hand-inked"),
            ("ink-cliff", "صخرهٔ لایه‌لایه", "hand-inked"),
            ("ink-whale", "نهنگ آبی", "hand-inked"),
            ("ink-compass", "گل قطب‌نما", "hand-inked"),
        ];
        for (var index = 0; index < stamps.Length; index++)
        {
            var stamp = stamps[index];
            b.Entity<Asset>().HasData(new Asset
            {
                Id = Guid.Parse($"30000000-0000-0000-0000-{index + 1:D12}"),
                PackId = packId,
                NameFa = stamp.Name,
                Category = stamp.Category,
                SvgUrl = stamp.Category == "hand-inked"
                    ? $"/assets/hand-inked/{stamp.Slug}.png"
                    : $"/assets/starter/{stamp.Slug}.svg",
                DefaultScale = 1
            });
        }

        b.Entity<Map>().HasData(new Map { Id = Guid.Parse("40000000-0000-0000-0000-000000000001"), Title = "مجمع‌الجزایر بادهای شرقی", Width = 1200, Height = 720, IsTemplate = true, CreatedAt = date, UpdatedAt = date, MapJson = """
{
  "schemaVersion": 1,
  "width": 1200,
  "height": 720,
  "title": "مجمع‌الجزایر بادهای شرقی",
  "layers": [
    {
      "id": "ocean",
      "visible": true,
      "locked": false,
      "opacity": 1
    },
    {
      "id": "land",
      "visible": true,
      "locked": false,
      "opacity": 1
    },
    {
      "id": "biomes",
      "visible": true,
      "locked": false,
      "opacity": 1
    },
    {
      "id": "paths",
      "visible": true,
      "locked": false,
      "opacity": 1
    },
    {
      "id": "stamps",
      "visible": true,
      "locked": false,
      "opacity": 1
    },
    {
      "id": "labels",
      "visible": true,
      "locked": false,
      "opacity": 1
    }
  ],
  "ocean": {
    "colors": [
      "#163952",
      "#286783"
    ],
    "texture": "waves"
  },
  "landmasses": [],
  "coastStyle": {
    "shallowsColor": "#65c9c3",
    "shallowsWidth": 20,
    "foamColor": "#e4edcf",
    "foamWidth": 4,
    "cliffColor": "#716044",
    "shadowOffsetY": 12,
    "shadowBlur": 10
  },
  "biomes": [
    {
      "id": "forest-floor",
      "landmassId": "east",
      "kind": "forest",
      "points": [
        680,
        280,
        810,
        280,
        810,
        360,
        680,
        360
      ],
      "opacity": 0.45
    }
  ],
  "paths": [
    {
      "id": "river",
      "kind": "river",
      "points": [
        770,
        210,
        800,
        250,
        760,
        300,
        810,
        360,
        870,
        420
      ],
      "tension": 0.5,
      "width": 9,
      "highlight": "#b4e5ed"
    },
    {
      "id": "trade",
      "kind": "trade",
      "points": [
        850,
        440,
        680,
        560,
        510,
        570,
        400,
        500
      ],
      "tension": 0.4,
      "width": 3,
      "dash": [
        10,
        8
      ]
    }
  ],
  "stamps": [
    {
      "id": "m0",
      "assetId": "mountain",
      "x": 660,
      "y": 175,
      "scale": 1.1,
      "rotation": 0
    },
    {
      "id": "m1",
      "assetId": "mountain",
      "x": 705,
      "y": 195,
      "scale": 1.1,
      "rotation": 0
    },
    {
      "id": "m2",
      "assetId": "mountain",
      "x": 750,
      "y": 175,
      "scale": 1.1,
      "rotation": 0
    },
    {
      "id": "m3",
      "assetId": "mountain",
      "x": 795,
      "y": 195,
      "scale": 1.1,
      "rotation": 0
    },
    {
      "id": "m4",
      "assetId": "mountain",
      "x": 840,
      "y": 175,
      "scale": 1.1,
      "rotation": 0
    },
    {
      "id": "t0",
      "assetId": "pine",
      "x": 660,
      "y": 290,
      "scale": 0.8,
      "rotation": 0
    },
    {
      "id": "t1",
      "assetId": "pine",
      "x": 690,
      "y": 290,
      "scale": 0.8,
      "rotation": 3
    },
    {
      "id": "t2",
      "assetId": "pine",
      "x": 720,
      "y": 290,
      "scale": 0.8,
      "rotation": 6
    },
    {
      "id": "t3",
      "assetId": "pine",
      "x": 750,
      "y": 290,
      "scale": 0.8,
      "rotation": 0
    },
    {
      "id": "t4",
      "assetId": "pine",
      "x": 780,
      "y": 290,
      "scale": 0.8,
      "rotation": 3
    },
    {
      "id": "t5",
      "assetId": "pine",
      "x": 660,
      "y": 320,
      "scale": 0.8,
      "rotation": 6
    },
    {
      "id": "t6",
      "assetId": "pine",
      "x": 690,
      "y": 320,
      "scale": 0.8,
      "rotation": 0
    },
    {
      "id": "t7",
      "assetId": "pine",
      "x": 720,
      "y": 320,
      "scale": 0.8,
      "rotation": 3
    },
    {
      "id": "t8",
      "assetId": "pine",
      "x": 750,
      "y": 320,
      "scale": 0.8,
      "rotation": 6
    },
    {
      "id": "t9",
      "assetId": "pine",
      "x": 780,
      "y": 320,
      "scale": 0.8,
      "rotation": 0
    },
    {
      "id": "t10",
      "assetId": "pine",
      "x": 660,
      "y": 350,
      "scale": 0.8,
      "rotation": 3
    },
    {
      "id": "t11",
      "assetId": "pine",
      "x": 690,
      "y": 350,
      "scale": 0.8,
      "rotation": 6
    },
    {
      "id": "t12",
      "assetId": "pine",
      "x": 720,
      "y": 350,
      "scale": 0.8,
      "rotation": 0
    },
    {
      "id": "t13",
      "assetId": "pine",
      "x": 750,
      "y": 350,
      "scale": 0.8,
      "rotation": 3
    },
    {
      "id": "t14",
      "assetId": "pine",
      "x": 780,
      "y": 350,
      "scale": 0.8,
      "rotation": 6
    },
    {
      "id": "capital",
      "assetId": "castle",
      "x": 810,
      "y": 340,
      "scale": 1.3,
      "rotation": 0
    },
    {
      "id": "harbor",
      "assetId": "port",
      "x": 850,
      "y": 410,
      "scale": 1,
      "rotation": 0
    },
    {
      "id": "rose",
      "assetId": "compass",
      "x": 1050,
      "y": 100,
      "scale": 1.4,
      "rotation": 0
    }
  ],
  "labels": [
    {
      "id": "label0",
      "text": "بادهای شرقی",
      "x": 760,
      "y": 100,
      "fontSize": 34,
      "fontFamily": "Lalezar",
      "direction": "rtl",
      "curved": true,
      "fill": "#f5edce",
      "halo": "#374c45"
    },
    {
      "id": "label1",
      "text": "رشته‌کوه سپید",
      "x": 750,
      "y": 170,
      "fontSize": 24,
      "fontFamily": "Lalezar",
      "direction": "rtl",
      "curved": true,
      "fill": "#f5edce",
      "halo": "#374c45"
    },
    {
      "id": "label2",
      "text": "جنگل زمرد",
      "x": 740,
      "y": 325,
      "fontSize": 24,
      "fontFamily": "Lalezar",
      "direction": "rtl",
      "curved": false,
      "fill": "#f5edce",
      "halo": "#374c45"
    },
    {
      "id": "label3",
      "text": "دژ آفتاب",
      "x": 845,
      "y": 365,
      "fontSize": 24,
      "fontFamily": "Lalezar",
      "direction": "rtl",
      "curved": false,
      "fill": "#f5edce",
      "halo": "#374c45"
    },
    {
      "id": "label4",
      "text": "بندر مهتاب",
      "x": 900,
      "y": 450,
      "fontSize": 22,
      "fontFamily": "Lalezar",
      "direction": "rtl",
      "curved": false,
      "fill": "#f5edce",
      "halo": "#374c45"
    },
    {
      "id": "label5",
      "text": "جزیرهٔ کهربا",
      "x": 310,
      "y": 430,
      "fontSize": 30,
      "fontFamily": "Lalezar",
      "direction": "rtl",
      "curved": true,
      "fill": "#f5edce",
      "halo": "#374c45"
    }
  ],
  "landmassStrokes": [
    {
      "points": [
        {
          "x": 710,
          "y": 205
        },
        {
          "x": 795,
          "y": 220
        },
        {
          "x": 820,
          "y": 300
        },
        {
          "x": 790,
          "y": 365
        },
        {
          "x": 825,
          "y": 390
        }
      ],
      "radius": 100,
      "roughness": 0.13,
      "mode": "add",
      "seed": 312
    },
    {
      "points": [
        {
          "x": 295,
          "y": 345
        },
        {
          "x": 335,
          "y": 385
        },
        {
          "x": 320,
          "y": 450
        }
      ],
      "radius": 103,
      "roughness": 0.16,
      "mode": "add",
      "seed": 718
    }
  ]
}
""" });
    }
}
