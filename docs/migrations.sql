IF OBJECT_ID(N'[__EFMigrationsHistory]') IS NULL
BEGIN
    CREATE TABLE [__EFMigrationsHistory] (
        [MigrationId] nvarchar(150) NOT NULL,
        [ProductVersion] nvarchar(32) NOT NULL,
        CONSTRAINT [PK___EFMigrationsHistory] PRIMARY KEY ([MigrationId])
    );
END;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261114224638_InitialCreate'
)
BEGIN
    CREATE TABLE [AssetPacks] (
        [Id] uniqueidentifier NOT NULL,
        [NameFa] nvarchar(160) NOT NULL,
        [IsPremium] bit NOT NULL,
        CONSTRAINT [PK_AssetPacks] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261114224638_InitialCreate'
)
BEGIN
    CREATE TABLE [SubscriptionPlans] (
        [Id] uniqueidentifier NOT NULL,
        [NameFa] nvarchar(100) NOT NULL,
        [PriceToman] decimal(18,0) NOT NULL,
        [MaxMaps] int NOT NULL,
        [MaxExportResolution] int NOT NULL,
        [AllowCommercialUse] bit NOT NULL,
        [AllowGridExport] bit NOT NULL,
        CONSTRAINT [PK_SubscriptionPlans] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_Plans_Limits] CHECK ([PriceToman] >= 0 AND [MaxMaps] > 0 AND [MaxExportResolution] > 0)
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261114224638_InitialCreate'
)
BEGIN
    CREATE TABLE [Users] (
        [Id] uniqueidentifier NOT NULL,
        [Email] nvarchar(320) NULL,
        [Phone] nvarchar(32) NULL,
        [DisplayName] nvarchar(160) NOT NULL,
        [PasswordHash] nvarchar(1024) NOT NULL,
        [Role] nvarchar(32) NOT NULL,
        [CreatedAt] datetimeoffset NOT NULL,
        CONSTRAINT [PK_Users] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_Users_Contact] CHECK ([Email] IS NOT NULL OR [Phone] IS NOT NULL)
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261114224638_InitialCreate'
)
BEGIN
    CREATE TABLE [Assets] (
        [Id] uniqueidentifier NOT NULL,
        [PackId] uniqueidentifier NOT NULL,
        [NameFa] nvarchar(160) NOT NULL,
        [Category] nvarchar(64) NOT NULL,
        [SvgUrl] nvarchar(2048) NOT NULL,
        [IsPremium] bit NOT NULL,
        [DefaultScale] float NOT NULL,
        CONSTRAINT [PK_Assets] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_Assets_Scale] CHECK ([DefaultScale] > 0),
        CONSTRAINT [FK_Assets_AssetPacks_PackId] FOREIGN KEY ([PackId]) REFERENCES [AssetPacks] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261114224638_InitialCreate'
)
BEGIN
    CREATE TABLE [Maps] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NULL,
        [Title] nvarchar(240) NOT NULL,
        [MapJson] nvarchar(max) NOT NULL,
        [ThumbnailUrl] nvarchar(2048) NULL,
        [Width] int NOT NULL,
        [Height] int NOT NULL,
        [IsTemplate] bit NOT NULL,
        [CreatedAt] datetimeoffset NOT NULL,
        [UpdatedAt] datetimeoffset NOT NULL,
        CONSTRAINT [PK_Maps] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_Maps_Dimensions] CHECK ([Width] > 0 AND [Height] > 0),
        CONSTRAINT [CK_Maps_Json] CHECK (ISJSON([MapJson]) = 1),
        CONSTRAINT [CK_Maps_Owner] CHECK ([IsTemplate] = 1 OR [UserId] IS NOT NULL),
        CONSTRAINT [FK_Maps_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261114224638_InitialCreate'
)
BEGIN
    CREATE TABLE [UserSubscriptions] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [PlanId] uniqueidentifier NOT NULL,
        [StartsAt] datetimeoffset NOT NULL,
        [EndsAt] datetimeoffset NOT NULL,
        [Status] nvarchar(24) NOT NULL,
        CONSTRAINT [PK_UserSubscriptions] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_Subscriptions_Dates] CHECK ([EndsAt] > [StartsAt]),
        CONSTRAINT [CK_Subscriptions_Status] CHECK ([Status] IN ('Active','Expired','Cancelled','Pending')),
        CONSTRAINT [FK_UserSubscriptions_SubscriptionPlans_PlanId] FOREIGN KEY ([PlanId]) REFERENCES [SubscriptionPlans] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_UserSubscriptions_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261114224638_InitialCreate'
)
BEGIN
    CREATE TABLE [ExportLogs] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [MapId] uniqueidentifier NOT NULL,
        [Format] nvarchar(8) NOT NULL,
        [Resolution] int NOT NULL,
        [ExportedAt] datetimeoffset NOT NULL,
        CONSTRAINT [PK_ExportLogs] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_Exports_Format] CHECK ([Format] IN ('PNG','JPG','PDF') AND [Resolution] > 0),
        CONSTRAINT [FK_ExportLogs_Maps_MapId] FOREIGN KEY ([MapId]) REFERENCES [Maps] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_ExportLogs_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261114224638_InitialCreate'
)
BEGIN
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'IsPremium', N'NameFa') AND [object_id] = OBJECT_ID(N'[AssetPacks]'))
        SET IDENTITY_INSERT [AssetPacks] ON;
    EXEC(N'INSERT INTO [AssetPacks] ([Id], [IsPremium], [NameFa])
    VALUES (''20000000-0000-0000-0000-000000000001'', CAST(0 AS bit), N''گنجینهٔ آغاز جهان'')');
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'IsPremium', N'NameFa') AND [object_id] = OBJECT_ID(N'[AssetPacks]'))
        SET IDENTITY_INSERT [AssetPacks] OFF;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261114224638_InitialCreate'
)
BEGIN
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'CreatedAt', N'Height', N'IsTemplate', N'MapJson', N'ThumbnailUrl', N'Title', N'UpdatedAt', N'UserId', N'Width') AND [object_id] = OBJECT_ID(N'[Maps]'))
        SET IDENTITY_INSERT [Maps] ON;
    EXEC(N'INSERT INTO [Maps] ([Id], [CreatedAt], [Height], [IsTemplate], [MapJson], [ThumbnailUrl], [Title], [UpdatedAt], [UserId], [Width])
    VALUES (''40000000-0000-0000-0000-000000000001'', ''2026-01-01T00:00:00.0000000+00:00'', 720, CAST(1 AS bit), CONCAT(CAST(N''{'' AS nvarchar(max)), nchar(13), nchar(10), N''  "schemaVersion": 1,'', nchar(13), nchar(10), N''  "width": 1200,'', nchar(13), nchar(10), N''  "height": 720,'', nchar(13), nchar(10), N''  "title": "مجمع‌الجزایر بادهای شرقی",'', nchar(13), nchar(10), N''  "layers": ['', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "ocean",'', nchar(13), nchar(10), N''      "visible": true,'', nchar(13), nchar(10), N''      "locked": false,'', nchar(13), nchar(10), N''      "opacity": 1'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "land",'', nchar(13), nchar(10), N''      "visible": true,'', nchar(13), nchar(10), N''      "locked": false,'', nchar(13), nchar(10), N''      "opacity": 1'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "biomes",'', nchar(13), nchar(10), N''      "visible": true,'', nchar(13), nchar(10), N''      "locked": false,'', nchar(13), nchar(10), N''      "opacity": 1'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "paths",'', nchar(13), nchar(10), N''      "visible": true,'', nchar(13), nchar(10), N''      "locked": false,'', nchar(13), nchar(10), N''      "opacity": 1'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "stamps",'', nchar(13), nchar(10), N''      "visible": true,'', nchar(13), nchar(10), N''      "locked": false,'', nchar(13), nchar(10), N''      "opacity": 1'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "labels",'', nchar(13), nchar(10), N''      "visible": true,'', nchar(13), nchar(10), N''      "locked": false,'', nchar(13), nchar(10), N''      "opacity": 1'', nchar(13), nchar(10), N''    }'', nchar(13), nchar(10), N''  ],'', nchar(13), nchar(10), N''  "ocean": {'', nchar(13), nchar(10), N''    "colors": ['', nchar(13), nchar(10), N''      "#163952",'', nchar(13), nchar(10), N''      "#286783"'', nchar(13), nchar(10), N''    ],'', nchar(13), nchar(10), N''    "texture": "waves"'', nchar(13), nchar(10), N''  },'', nchar(13), nchar(10), N''  "landmasses": ['', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "east",'', nchar(13), nchar(10), N''      "points": ['', nchar(13), nchar(10), N''        610,'', nchar(13), nchar(10), N''        160,'', nchar(13), nchar(10), N''        730,'', nchar(13), nchar(10), N''        105,'', nchar(13), nchar(10), N''        880,'', nchar(13), nchar(10), N''        160,'', nchar(13), nchar(10), N''        940,'', nchar(13), nchar(10), N''        300,'', nchar(13), nchar(10), N''        900,'', nchar(13), nchar(10), N''        420,'', nchar(13), nchar(10), N''        780,'', nchar(13), nchar(10), N''        470,'', nchar(13), nchar(10), N''        670,'', nchar(13), nchar(10), N''        380,'', nchar(13), nchar(10), N''        580,'', nchar(13), nchar(10), N''        290'', nchar(13), nchar(10), N''      ],'', nchar(13), nchar(10), N''      "biome": "grassland"'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "west",'', nchar(13), nchar(10), N''      "points": ['', nchar(13), nchar(10), N''        180,'', nchar(13), nchar(10), N''        340,'', nchar(13), nchar(10), N''        270,'', nchar(13), nchar(10), N''        240,'', nchar(13), nchar(10), N''        400,'', nchar(13), nchar(10), N''        270,'', nchar(13), nchar(10), N''        470,'', nchar(13), nchar(10), N''        390,'', nchar(13), nchar(10), N''        420,'', CONCAT(CAST(nchar(13) AS nvarchar(max)), nchar(10), N''        530,'', nchar(13), nchar(10), N''        270,'', nchar(13), nchar(10), N''        560,'', nchar(13), nchar(10), N''        160,'', nchar(13), nchar(10), N''        470'', nchar(13), nchar(10), N''      ],'', nchar(13), nchar(10), N''      "biome": "desert"'', nchar(13), nchar(10), N''    }'', nchar(13), nchar(10), N''  ],'', nchar(13), nchar(10), N''  "coastStyle": {'', nchar(13), nchar(10), N''    "shallowsColor": "#65c9c3",'', nchar(13), nchar(10), N''    "shallowsWidth": 20,'', nchar(13), nchar(10), N''    "foamColor": "#e4edcf",'', nchar(13), nchar(10), N''    "foamWidth": 4,'', nchar(13), nchar(10), N''    "cliffColor": "#716044",'', nchar(13), nchar(10), N''    "shadowOffsetY": 12,'', nchar(13), nchar(10), N''    "shadowBlur": 10'', nchar(13), nchar(10), N''  },'', nchar(13), nchar(10), N''  "biomes": ['', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "forest-floor",'', nchar(13), nchar(10), N''      "landmassId": "east",'', nchar(13), nchar(10), N''      "kind": "forest",'', nchar(13), nchar(10), N''      "points": ['', nchar(13), nchar(10), N''        680,'', nchar(13), nchar(10), N''        280,'', nchar(13), nchar(10), N''        810,'', nchar(13), nchar(10), N''        280,'', nchar(13), nchar(10), N''        810,'', nchar(13), nchar(10), N''        360,'', nchar(13), nchar(10), N''        680,'', nchar(13), nchar(10), N''        360'', nchar(13), nchar(10), N''      ],'', nchar(13), nchar(10), N''      "opacity": 0.45'', nchar(13), nchar(10), N''    }'', nchar(13), nchar(10), N''  ],'', nchar(13), nchar(10), N''  "paths": ['', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "river",'', nchar(13), nchar(10), N''      "kind": "river",'', nchar(13), nchar(10), N''      "points": ['', nchar(13), nchar(10), N''        770,'', nchar(13), nchar(10), N''        210,'', nchar(13), nchar(10), N''        800,'', nchar(13), nchar(10), N''        250,'', nchar(13), nchar(10), N''        760,'', nchar(13), nchar(10), N''        300,'', nchar(13), nchar(10), N''        810,'', nchar(13), nchar(10), N''        360,'', nchar(13), nchar(10), N''        870,'', nchar(13), nchar(10), N''        420'', nchar(13), nchar(10), N''      ],'', nchar(13), nchar(10), N''      "tension": 0.5,'', nchar(13), nchar(10), N''      "width": 9,'', nchar(13), nchar(10), N''      "highlight": "#b4e5ed"'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "trade",'', nchar(13), nchar(10), N''      "kind": "trade",'', nchar(13), nchar(10), N''      "points": ['', nchar(13), nchar(10), N''        850,'', nchar(13), nchar(10), N''        440,'', nchar(13), nchar(10), N''        680,'', nchar(13), nchar(10), N''        560,'', nchar(13), nchar(10), N''        510,'', nchar(13), nchar(10), N''        570,'', nchar(13), nchar(10), N''        400,'', nchar(13), nchar(10), N''        500'', nchar(13), nchar(10), N''      ],'', nchar(13), nchar(10), N''      "tension": 0.4,'', nchar(13), nchar(10), N''      "width": 3,'', nchar(13), nchar(10), N''      "dash": ['', nchar(13), nchar(10), N''        10,'', nchar(13), nchar(10), N''        8'', nchar(13), nchar(10), N''      ]'', nchar(13), nchar(10), N''    }'', nchar(13), nchar(10), N''  ],'', nchar(13), nchar(10), N''  "stamps": ['', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "m0",'', nchar(13), nchar(10), N''      "assetId": "mountain",'', nchar(13), nchar(10), N''      "x": 660,'', nchar(13), nchar(10), N''      "y": 175,'', nchar(13), nchar(10), N''      "scale": 1.1,'', nchar(13), CONCAT(CAST(nchar(10) AS nvarchar(max)), N''      "rotation": 0'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "m1",'', nchar(13), nchar(10), N''      "assetId": "mountain",'', nchar(13), nchar(10), N''      "x": 705,'', nchar(13), nchar(10), N''      "y": 195,'', nchar(13), nchar(10), N''      "scale": 1.1,'', nchar(13), nchar(10), N''      "rotation": 0'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "m2",'', nchar(13), nchar(10), N''      "assetId": "mountain",'', nchar(13), nchar(10), N''      "x": 750,'', nchar(13), nchar(10), N''      "y": 175,'', nchar(13), nchar(10), N''      "scale": 1.1,'', nchar(13), nchar(10), N''      "rotation": 0'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "m3",'', nchar(13), nchar(10), N''      "assetId": "mountain",'', nchar(13), nchar(10), N''      "x": 795,'', nchar(13), nchar(10), N''      "y": 195,'', nchar(13), nchar(10), N''      "scale": 1.1,'', nchar(13), nchar(10), N''      "rotation": 0'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "m4",'', nchar(13), nchar(10), N''      "assetId": "mountain",'', nchar(13), nchar(10), N''      "x": 840,'', nchar(13), nchar(10), N''      "y": 175,'', nchar(13), nchar(10), N''      "scale": 1.1,'', nchar(13), nchar(10), N''      "rotation": 0'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "t0",'', nchar(13), nchar(10), N''      "assetId": "pine",'', nchar(13), nchar(10), N''      "x": 660,'', nchar(13), nchar(10), N''      "y": 290,'', nchar(13), nchar(10), N''      "scale": 0.8,'', nchar(13), nchar(10), N''      "rotation": 0'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "t1",'', nchar(13), nchar(10), N''      "assetId": "pine",'', nchar(13), nchar(10), N''      "x": 690,'', nchar(13), nchar(10), N''      "y": 290,'', nchar(13), nchar(10), N''      "scale": 0.8,'', nchar(13), nchar(10), N''      "rotation": 3'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "t2",'', nchar(13), nchar(10), N''      "assetId": "pine",'', nchar(13), nchar(10), N''      "x": 720,'', nchar(13), nchar(10), N''      "y": 290,'', nchar(13), nchar(10), N''      "scale": 0.8,'', nchar(13), nchar(10), N''      "rotation": 6'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "t3",'', nchar(13), nchar(10), N''      "assetId": "pine",'', nchar(13), nchar(10), N''      "x": 750,'', nchar(13), nchar(10), N''      "y": 290,'', nchar(13), nchar(10), N''      "scale": 0.8,'', nchar(13), nchar(10), N''      "rotation": 0'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "t4",'', nchar(13), nchar(10), N''      "assetId": "pine",'', nchar(13), nchar(10), N''      "x": 780,'', nchar(13), nchar(10), N''      "y": 290,'', nchar(13), nchar(10), N''      "scale": 0.8,'', nchar(13), nchar(10), N''      "rotation": 3'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "t5",'', nchar(13), nchar(10), N''      "assetId": "pine",'', nchar(13), nchar(10), N''      "x": 660,'', nchar(13), nchar(10), N''      "y": 320,'', nchar(13), nchar(10), N''      "scale": 0.8,'', nchar(13), nchar(10), N''      "rotation": 6'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "t6",'', nchar(13), nchar(10), CONCAT(CAST(N''      "assetId": "pine",'' AS nvarchar(max)), nchar(13), nchar(10), N''      "x": 690,'', nchar(13), nchar(10), N''      "y": 320,'', nchar(13), nchar(10), N''      "scale": 0.8,'', nchar(13), nchar(10), N''      "rotation": 0'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "t7",'', nchar(13), nchar(10), N''      "assetId": "pine",'', nchar(13), nchar(10), N''      "x": 720,'', nchar(13), nchar(10), N''      "y": 320,'', nchar(13), nchar(10), N''      "scale": 0.8,'', nchar(13), nchar(10), N''      "rotation": 3'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "t8",'', nchar(13), nchar(10), N''      "assetId": "pine",'', nchar(13), nchar(10), N''      "x": 750,'', nchar(13), nchar(10), N''      "y": 320,'', nchar(13), nchar(10), N''      "scale": 0.8,'', nchar(13), nchar(10), N''      "rotation": 6'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "t9",'', nchar(13), nchar(10), N''      "assetId": "pine",'', nchar(13), nchar(10), N''      "x": 780,'', nchar(13), nchar(10), N''      "y": 320,'', nchar(13), nchar(10), N''      "scale": 0.8,'', nchar(13), nchar(10), N''      "rotation": 0'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "t10",'', nchar(13), nchar(10), N''      "assetId": "pine",'', nchar(13), nchar(10), N''      "x": 660,'', nchar(13), nchar(10), N''      "y": 350,'', nchar(13), nchar(10), N''      "scale": 0.8,'', nchar(13), nchar(10), N''      "rotation": 3'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "t11",'', nchar(13), nchar(10), N''      "assetId": "pine",'', nchar(13), nchar(10), N''      "x": 690,'', nchar(13), nchar(10), N''      "y": 350,'', nchar(13), nchar(10), N''      "scale": 0.8,'', nchar(13), nchar(10), N''      "rotation": 6'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "t12",'', nchar(13), nchar(10), N''      "assetId": "pine",'', nchar(13), nchar(10), N''      "x": 720,'', nchar(13), nchar(10), N''      "y": 350,'', nchar(13), nchar(10), N''      "scale": 0.8,'', nchar(13), nchar(10), N''      "rotation": 0'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "t13",'', nchar(13), nchar(10), N''      "assetId": "pine",'', nchar(13), nchar(10), N''      "x": 750,'', nchar(13), nchar(10), N''      "y": 350,'', nchar(13), nchar(10), N''      "scale": 0.8,'', nchar(13), nchar(10), N''      "rotation": 3'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "t14",'', nchar(13), nchar(10), N''      "assetId": "pine",'', nchar(13), nchar(10), N''      "x": 780,'', nchar(13), nchar(10), N''      "y": 350,'', nchar(13), nchar(10), N''      "scale": 0.8,'', nchar(13), nchar(10), N''      "rotation": 6'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "capital",'', nchar(13), nchar(10), N''      "assetId": "castle",'', nchar(13), nchar(10), N''      "x": 810,'', nchar(13), nchar(10), N''      "y": 340,'', nchar(13), nchar(10), N''      "scale": 1.3,'', nchar(13), nchar(10), N''      "rotation": 0'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "harbor",'', nchar(13), nchar(10), N''      "assetId": "port",'', nchar(13), nchar(10), N''      "x": 850,'', nchar(13), nchar(10), N''      "y": 410,'', nchar(13), nchar(10), N''      "scale": 1,'', nchar(13), nchar(10), N''      "rotation": 0'', CONCAT(CAST(nchar(13) AS nvarchar(max)), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "rose",'', nchar(13), nchar(10), N''      "assetId": "compass",'', nchar(13), nchar(10), N''      "x": 1050,'', nchar(13), nchar(10), N''      "y": 100,'', nchar(13), nchar(10), N''      "scale": 1.4,'', nchar(13), nchar(10), N''      "rotation": 0'', nchar(13), nchar(10), N''    }'', nchar(13), nchar(10), N''  ],'', nchar(13), nchar(10), N''  "labels": ['', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "label0",'', nchar(13), nchar(10), N''      "text": "بادهای شرقی",'', nchar(13), nchar(10), N''      "x": 760,'', nchar(13), nchar(10), N''      "y": 100,'', nchar(13), nchar(10), N''      "fontSize": 34,'', nchar(13), nchar(10), N''      "fontFamily": "Lalezar",'', nchar(13), nchar(10), N''      "direction": "rtl",'', nchar(13), nchar(10), N''      "curved": true,'', nchar(13), nchar(10), N''      "fill": "#f5edce",'', nchar(13), nchar(10), N''      "halo": "#374c45"'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "label1",'', nchar(13), nchar(10), N''      "text": "رشته‌کوه سپید",'', nchar(13), nchar(10), N''      "x": 750,'', nchar(13), nchar(10), N''      "y": 170,'', nchar(13), nchar(10), N''      "fontSize": 24,'', nchar(13), nchar(10), N''      "fontFamily": "Lalezar",'', nchar(13), nchar(10), N''      "direction": "rtl",'', nchar(13), nchar(10), N''      "curved": true,'', nchar(13), nchar(10), N''      "fill": "#f5edce",'', nchar(13), nchar(10), N''      "halo": "#374c45"'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "label2",'', nchar(13), nchar(10), N''      "text": "جنگل زمرد",'', nchar(13), nchar(10), N''      "x": 740,'', nchar(13), nchar(10), N''      "y": 325,'', nchar(13), nchar(10), N''      "fontSize": 24,'', nchar(13), nchar(10), N''      "fontFamily": "Lalezar",'', nchar(13), nchar(10), N''      "direction": "rtl",'', nchar(13), nchar(10), N''      "curved": false,'', nchar(13), nchar(10), N''      "fill": "#f5edce",'', nchar(13), nchar(10), N''      "halo": "#374c45"'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "label3",'', nchar(13), nchar(10), N''      "text": "دژ آفتاب",'', nchar(13), nchar(10), N''      "x": 845,'', nchar(13), nchar(10), N''      "y": 365,'', nchar(13), nchar(10), N''      "fontSize": 24,'', nchar(13), nchar(10), N''      "fontFamily": "Lalezar",'', nchar(13), nchar(10), N''      "direction": "rtl",'', nchar(13), nchar(10), N''      "curved": false,'', nchar(13), nchar(10), N''      "fill": "#f5edce",'', nchar(13), nchar(10), N''      "halo": "#374c45"'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "label4",'', nchar(13), nchar(10), N''      "text": "بندر مهتاب",'', nchar(13), nchar(10), N''      "x": 900,'', nchar(13), nchar(10), N''      "y": 450,'', nchar(13), nchar(10), N''      "fontSize": 22,'', nchar(13), nchar(10), N''      "fontFamily": "Lalezar",'', nchar(13), nchar(10), N''      "direction": "rtl",'', nchar(13), nchar(10), N''      "curved": false,'', nchar(13), nchar(10), N''      "fill": "#f5edce",'', nchar(13), nchar(10), N''      "halo": "#374c45"'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "label5",'', nchar(13), nchar(10), N''      "text": "جزیرهٔ کهربا",'', nchar(13), nchar(10), N''      "x": 310,'', nchar(13), nchar(10), N''      "y": 430,'', nchar(13), nchar(10), N''      "fontSize": 30,'', nchar(13), nchar(10), N''      "fontFamily": "Lalezar",'', nchar(13), nchar(10), N''      "direction": "rtl",'', nchar(13), nchar(10), N''      "curved": true,'', nchar(13), nchar(10), N''      "fill": "#f5edce",'', nchar(13), nchar(10), N''      "halo": "#374c45"'', nchar(13), nchar(10), N''    }'', nchar(13), nchar(10), N''  ]'', nchar(13), CONCAT(CAST(nchar(10) AS nvarchar(max)), N''}'')))))), NULL, N''مجمع‌الجزایر بادهای شرقی'', ''2026-01-01T00:00:00.0000000+00:00'', NULL, 1200)');
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'CreatedAt', N'Height', N'IsTemplate', N'MapJson', N'ThumbnailUrl', N'Title', N'UpdatedAt', N'UserId', N'Width') AND [object_id] = OBJECT_ID(N'[Maps]'))
        SET IDENTITY_INSERT [Maps] OFF;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261114224638_InitialCreate'
)
BEGIN
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'AllowCommercialUse', N'AllowGridExport', N'MaxExportResolution', N'MaxMaps', N'NameFa', N'PriceToman') AND [object_id] = OBJECT_ID(N'[SubscriptionPlans]'))
        SET IDENTITY_INSERT [SubscriptionPlans] ON;
    EXEC(N'INSERT INTO [SubscriptionPlans] ([Id], [AllowCommercialUse], [AllowGridExport], [MaxExportResolution], [MaxMaps], [NameFa], [PriceToman])
    VALUES (''10000000-0000-0000-0000-000000000001'', CAST(0 AS bit), CAST(0 AS bit), 2048, 3, N''رایگان'', 0.0),
    (''10000000-0000-0000-0000-000000000002'', CAST(1 AS bit), CAST(1 AS bit), 4096, 30, N''داستان‌نویس'', 199000.0),
    (''10000000-0000-0000-0000-000000000003'', CAST(1 AS bit), CAST(1 AS bit), 8192, 200, N''جهان‌ساز'', 499000.0)');
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'AllowCommercialUse', N'AllowGridExport', N'MaxExportResolution', N'MaxMaps', N'NameFa', N'PriceToman') AND [object_id] = OBJECT_ID(N'[SubscriptionPlans]'))
        SET IDENTITY_INSERT [SubscriptionPlans] OFF;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261114224638_InitialCreate'
)
BEGIN
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Category', N'DefaultScale', N'IsPremium', N'NameFa', N'PackId', N'SvgUrl') AND [object_id] = OBJECT_ID(N'[Assets]'))
        SET IDENTITY_INSERT [Assets] ON;
    EXEC(N'INSERT INTO [Assets] ([Id], [Category], [DefaultScale], [IsPremium], [NameFa], [PackId], [SvgUrl])
    VALUES (''30000000-0000-0000-0000-000000000001'', N''settlement'', 1.0E0, CAST(0 AS bit), N''قلعه'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/castle.svg''),
    (''30000000-0000-0000-0000-000000000002'', N''settlement'', 1.0E0, CAST(0 AS bit), N''روستا'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/village.svg''),
    (''30000000-0000-0000-0000-000000000003'', N''settlement'', 1.0E0, CAST(0 AS bit), N''بندر'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/port.svg''),
    (''30000000-0000-0000-0000-000000000004'', N''terrain'', 1.0E0, CAST(0 AS bit), N''کوهستان'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/mountain.svg''),
    (''30000000-0000-0000-0000-000000000005'', N''terrain'', 1.0E0, CAST(0 AS bit), N''کاج'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/pine.svg''),
    (''30000000-0000-0000-0000-000000000006'', N''terrain'', 1.0E0, CAST(0 AS bit), N''بلوط'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/oak.svg''),
    (''30000000-0000-0000-0000-000000000007'', N''decoration'', 1.0E0, CAST(0 AS bit), N''کشتی'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/ship.svg''),
    (''30000000-0000-0000-0000-000000000008'', N''decoration'', 1.0E0, CAST(0 AS bit), N''قطب‌نما'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/compass.svg''),
    (''30000000-0000-0000-0000-000000000009'', N''decoration'', 1.0E0, CAST(0 AS bit), N''هیولای دریا'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/monster.svg''),
    (''30000000-0000-0000-0000-000000000010'', N''marker'', 1.0E0, CAST(0 AS bit), N''نشان'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/pin.svg'')');
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Category', N'DefaultScale', N'IsPremium', N'NameFa', N'PackId', N'SvgUrl') AND [object_id] = OBJECT_ID(N'[Assets]'))
        SET IDENTITY_INSERT [Assets] OFF;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261114224638_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Assets_PackId_Category] ON [Assets] ([PackId], [Category]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261114224638_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_ExportLogs_MapId] ON [ExportLogs] ([MapId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261114224638_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_ExportLogs_UserId_ExportedAt] ON [ExportLogs] ([UserId], [ExportedAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261114224638_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Maps_IsTemplate] ON [Maps] ([IsTemplate]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261114224638_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Maps_UserId_UpdatedAt] ON [Maps] ([UserId], [UpdatedAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261114224638_InitialCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_Users_Email] ON [Users] ([Email]) WHERE [Email] IS NOT NULL');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261114224638_InitialCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_Users_Phone] ON [Users] ([Phone]) WHERE [Phone] IS NOT NULL');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261114224638_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_UserSubscriptions_PlanId] ON [UserSubscriptions] ([PlanId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261114224638_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_UserSubscriptions_UserId_Status_EndsAt] ON [UserSubscriptions] ([UserId], [Status], [EndsAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261114224638_InitialCreate'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261114224638_InitialCreate', N'9.0.11');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261115081613_MapConcurrency'
)
BEGIN
    ALTER TABLE [Maps] ADD [Version] rowversion NOT NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261115081613_MapConcurrency'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261115081613_MapConcurrency', N'9.0.11');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261115094710_OrganicStarterLandmass'
)
BEGIN
    EXEC(N'UPDATE [Maps] SET [MapJson] = CONCAT(CAST(N''{'' AS nvarchar(max)), nchar(13), nchar(10), N''  "schemaVersion": 1,'', nchar(13), nchar(10), N''  "width": 1200,'', nchar(13), nchar(10), N''  "height": 720,'', nchar(13), nchar(10), N''  "title": "مجمع‌الجزایر بادهای شرقی",'', nchar(13), nchar(10), N''  "layers": ['', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "ocean",'', nchar(13), nchar(10), N''      "visible": true,'', nchar(13), nchar(10), N''      "locked": false,'', nchar(13), nchar(10), N''      "opacity": 1'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "land",'', nchar(13), nchar(10), N''      "visible": true,'', nchar(13), nchar(10), N''      "locked": false,'', nchar(13), nchar(10), N''      "opacity": 1'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "biomes",'', nchar(13), nchar(10), N''      "visible": true,'', nchar(13), nchar(10), N''      "locked": false,'', nchar(13), nchar(10), N''      "opacity": 1'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "paths",'', nchar(13), nchar(10), N''      "visible": true,'', nchar(13), nchar(10), N''      "locked": false,'', nchar(13), nchar(10), N''      "opacity": 1'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "stamps",'', nchar(13), nchar(10), N''      "visible": true,'', nchar(13), nchar(10), N''      "locked": false,'', nchar(13), nchar(10), N''      "opacity": 1'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "labels",'', nchar(13), nchar(10), N''      "visible": true,'', nchar(13), nchar(10), N''      "locked": false,'', nchar(13), nchar(10), N''      "opacity": 1'', nchar(13), nchar(10), N''    }'', nchar(13), nchar(10), N''  ],'', nchar(13), nchar(10), N''  "ocean": {'', nchar(13), nchar(10), N''    "colors": ['', nchar(13), nchar(10), N''      "#163952",'', nchar(13), nchar(10), N''      "#286783"'', nchar(13), nchar(10), N''    ],'', nchar(13), nchar(10), N''    "texture": "waves"'', nchar(13), nchar(10), N''  },'', nchar(13), nchar(10), N''  "landmasses": [],'', nchar(13), nchar(10), N''  "coastStyle": {'', nchar(13), nchar(10), N''    "shallowsColor": "#65c9c3",'', nchar(13), nchar(10), N''    "shallowsWidth": 20,'', nchar(13), nchar(10), N''    "foamColor": "#e4edcf",'', nchar(13), nchar(10), N''    "foamWidth": 4,'', nchar(13), nchar(10), N''    "cliffColor": "#716044",'', nchar(13), nchar(10), N''    "shadowOffsetY": 12,'', nchar(13), nchar(10), N''    "shadowBlur": 10'', nchar(13), nchar(10), N''  },'', nchar(13), nchar(10), N''  "biomes": ['', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "forest-floor",'', nchar(13), nchar(10), N''      "landmassId": "east",'', nchar(13), nchar(10), N''      "kind": "forest",'', nchar(13), nchar(10), N''      "points": ['', nchar(13), nchar(10), N''        680,'', nchar(13), nchar(10), N''        280,'', nchar(13), nchar(10), N''        810,'', nchar(13), nchar(10), N''        280,'', nchar(13), nchar(10), N''        810,'', nchar(13), nchar(10), N''        360,'', nchar(13), nchar(10), N''        680,'', nchar(13), nchar(10), N''        360'', nchar(13), nchar(10), N''      ],'', nchar(13), nchar(10), N''      "opacity": 0.45'', nchar(13), nchar(10), N''    }'', nchar(13), nchar(10), N''  ],'', nchar(13), nchar(10), N''  "paths": ['', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "river",'', nchar(13), nchar(10), N''      "kind": "river",'', nchar(13), nchar(10), N''      "points": ['', nchar(13), nchar(10), N''        770,'', nchar(13), nchar(10), N''        210,'', CONCAT(CAST(nchar(13) AS nvarchar(max)), nchar(10), N''        800,'', nchar(13), nchar(10), N''        250,'', nchar(13), nchar(10), N''        760,'', nchar(13), nchar(10), N''        300,'', nchar(13), nchar(10), N''        810,'', nchar(13), nchar(10), N''        360,'', nchar(13), nchar(10), N''        870,'', nchar(13), nchar(10), N''        420'', nchar(13), nchar(10), N''      ],'', nchar(13), nchar(10), N''      "tension": 0.5,'', nchar(13), nchar(10), N''      "width": 9,'', nchar(13), nchar(10), N''      "highlight": "#b4e5ed"'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "trade",'', nchar(13), nchar(10), N''      "kind": "trade",'', nchar(13), nchar(10), N''      "points": ['', nchar(13), nchar(10), N''        850,'', nchar(13), nchar(10), N''        440,'', nchar(13), nchar(10), N''        680,'', nchar(13), nchar(10), N''        560,'', nchar(13), nchar(10), N''        510,'', nchar(13), nchar(10), N''        570,'', nchar(13), nchar(10), N''        400,'', nchar(13), nchar(10), N''        500'', nchar(13), nchar(10), N''      ],'', nchar(13), nchar(10), N''      "tension": 0.4,'', nchar(13), nchar(10), N''      "width": 3,'', nchar(13), nchar(10), N''      "dash": ['', nchar(13), nchar(10), N''        10,'', nchar(13), nchar(10), N''        8'', nchar(13), nchar(10), N''      ]'', nchar(13), nchar(10), N''    }'', nchar(13), nchar(10), N''  ],'', nchar(13), nchar(10), N''  "stamps": ['', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "m0",'', nchar(13), nchar(10), N''      "assetId": "mountain",'', nchar(13), nchar(10), N''      "x": 660,'', nchar(13), nchar(10), N''      "y": 175,'', nchar(13), nchar(10), N''      "scale": 1.1,'', nchar(13), nchar(10), N''      "rotation": 0'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "m1",'', nchar(13), nchar(10), N''      "assetId": "mountain",'', nchar(13), nchar(10), N''      "x": 705,'', nchar(13), nchar(10), N''      "y": 195,'', nchar(13), nchar(10), N''      "scale": 1.1,'', nchar(13), nchar(10), N''      "rotation": 0'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "m2",'', nchar(13), nchar(10), N''      "assetId": "mountain",'', nchar(13), nchar(10), N''      "x": 750,'', nchar(13), nchar(10), N''      "y": 175,'', nchar(13), nchar(10), N''      "scale": 1.1,'', nchar(13), nchar(10), N''      "rotation": 0'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "m3",'', nchar(13), nchar(10), N''      "assetId": "mountain",'', nchar(13), nchar(10), N''      "x": 795,'', nchar(13), nchar(10), N''      "y": 195,'', nchar(13), nchar(10), N''      "scale": 1.1,'', nchar(13), nchar(10), N''      "rotation": 0'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "m4",'', nchar(13), nchar(10), N''      "assetId": "mountain",'', nchar(13), nchar(10), N''      "x": 840,'', nchar(13), nchar(10), N''      "y": 175,'', nchar(13), nchar(10), N''      "scale": 1.1,'', nchar(13), nchar(10), N''      "rotation": 0'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "t0",'', nchar(13), nchar(10), N''      "assetId": "pine",'', nchar(13), nchar(10), N''      "x": 660,'', nchar(13), nchar(10), N''      "y": 290,'', nchar(13), nchar(10), N''      "scale": 0.8,'', nchar(13), nchar(10), N''      "rotation": 0'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), CONCAT(CAST(nchar(10) AS nvarchar(max)), N''      "id": "t1",'', nchar(13), nchar(10), N''      "assetId": "pine",'', nchar(13), nchar(10), N''      "x": 690,'', nchar(13), nchar(10), N''      "y": 290,'', nchar(13), nchar(10), N''      "scale": 0.8,'', nchar(13), nchar(10), N''      "rotation": 3'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "t2",'', nchar(13), nchar(10), N''      "assetId": "pine",'', nchar(13), nchar(10), N''      "x": 720,'', nchar(13), nchar(10), N''      "y": 290,'', nchar(13), nchar(10), N''      "scale": 0.8,'', nchar(13), nchar(10), N''      "rotation": 6'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "t3",'', nchar(13), nchar(10), N''      "assetId": "pine",'', nchar(13), nchar(10), N''      "x": 750,'', nchar(13), nchar(10), N''      "y": 290,'', nchar(13), nchar(10), N''      "scale": 0.8,'', nchar(13), nchar(10), N''      "rotation": 0'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "t4",'', nchar(13), nchar(10), N''      "assetId": "pine",'', nchar(13), nchar(10), N''      "x": 780,'', nchar(13), nchar(10), N''      "y": 290,'', nchar(13), nchar(10), N''      "scale": 0.8,'', nchar(13), nchar(10), N''      "rotation": 3'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "t5",'', nchar(13), nchar(10), N''      "assetId": "pine",'', nchar(13), nchar(10), N''      "x": 660,'', nchar(13), nchar(10), N''      "y": 320,'', nchar(13), nchar(10), N''      "scale": 0.8,'', nchar(13), nchar(10), N''      "rotation": 6'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "t6",'', nchar(13), nchar(10), N''      "assetId": "pine",'', nchar(13), nchar(10), N''      "x": 690,'', nchar(13), nchar(10), N''      "y": 320,'', nchar(13), nchar(10), N''      "scale": 0.8,'', nchar(13), nchar(10), N''      "rotation": 0'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "t7",'', nchar(13), nchar(10), N''      "assetId": "pine",'', nchar(13), nchar(10), N''      "x": 720,'', nchar(13), nchar(10), N''      "y": 320,'', nchar(13), nchar(10), N''      "scale": 0.8,'', nchar(13), nchar(10), N''      "rotation": 3'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "t8",'', nchar(13), nchar(10), N''      "assetId": "pine",'', nchar(13), nchar(10), N''      "x": 750,'', nchar(13), nchar(10), N''      "y": 320,'', nchar(13), nchar(10), N''      "scale": 0.8,'', nchar(13), nchar(10), N''      "rotation": 6'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "t9",'', nchar(13), nchar(10), N''      "assetId": "pine",'', nchar(13), nchar(10), N''      "x": 780,'', nchar(13), nchar(10), N''      "y": 320,'', nchar(13), nchar(10), N''      "scale": 0.8,'', nchar(13), nchar(10), N''      "rotation": 0'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "t10",'', nchar(13), nchar(10), N''      "assetId": "pine",'', nchar(13), nchar(10), N''      "x": 660,'', nchar(13), nchar(10), N''      "y": 350,'', nchar(13), nchar(10), N''      "scale": 0.8,'', nchar(13), nchar(10), N''      "rotation": 3'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "t11",'', nchar(13), nchar(10), N''      "assetId": "pine",'', nchar(13), nchar(10), N''      "x": 690,'', nchar(13), nchar(10), N''      "y": 350,'', nchar(13), nchar(10), CONCAT(CAST(N''      "scale": 0.8,'' AS nvarchar(max)), nchar(13), nchar(10), N''      "rotation": 6'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "t12",'', nchar(13), nchar(10), N''      "assetId": "pine",'', nchar(13), nchar(10), N''      "x": 720,'', nchar(13), nchar(10), N''      "y": 350,'', nchar(13), nchar(10), N''      "scale": 0.8,'', nchar(13), nchar(10), N''      "rotation": 0'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "t13",'', nchar(13), nchar(10), N''      "assetId": "pine",'', nchar(13), nchar(10), N''      "x": 750,'', nchar(13), nchar(10), N''      "y": 350,'', nchar(13), nchar(10), N''      "scale": 0.8,'', nchar(13), nchar(10), N''      "rotation": 3'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "t14",'', nchar(13), nchar(10), N''      "assetId": "pine",'', nchar(13), nchar(10), N''      "x": 780,'', nchar(13), nchar(10), N''      "y": 350,'', nchar(13), nchar(10), N''      "scale": 0.8,'', nchar(13), nchar(10), N''      "rotation": 6'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "capital",'', nchar(13), nchar(10), N''      "assetId": "castle",'', nchar(13), nchar(10), N''      "x": 810,'', nchar(13), nchar(10), N''      "y": 340,'', nchar(13), nchar(10), N''      "scale": 1.3,'', nchar(13), nchar(10), N''      "rotation": 0'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "harbor",'', nchar(13), nchar(10), N''      "assetId": "port",'', nchar(13), nchar(10), N''      "x": 850,'', nchar(13), nchar(10), N''      "y": 410,'', nchar(13), nchar(10), N''      "scale": 1,'', nchar(13), nchar(10), N''      "rotation": 0'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "rose",'', nchar(13), nchar(10), N''      "assetId": "compass",'', nchar(13), nchar(10), N''      "x": 1050,'', nchar(13), nchar(10), N''      "y": 100,'', nchar(13), nchar(10), N''      "scale": 1.4,'', nchar(13), nchar(10), N''      "rotation": 0'', nchar(13), nchar(10), N''    }'', nchar(13), nchar(10), N''  ],'', nchar(13), nchar(10), N''  "labels": ['', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "label0",'', nchar(13), nchar(10), N''      "text": "بادهای شرقی",'', nchar(13), nchar(10), N''      "x": 760,'', nchar(13), nchar(10), N''      "y": 100,'', nchar(13), nchar(10), N''      "fontSize": 34,'', nchar(13), nchar(10), N''      "fontFamily": "Lalezar",'', nchar(13), nchar(10), N''      "direction": "rtl",'', nchar(13), nchar(10), N''      "curved": true,'', nchar(13), nchar(10), N''      "fill": "#f5edce",'', nchar(13), nchar(10), N''      "halo": "#374c45"'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "label1",'', nchar(13), nchar(10), N''      "text": "رشته‌کوه سپید",'', nchar(13), nchar(10), N''      "x": 750,'', nchar(13), nchar(10), N''      "y": 170,'', nchar(13), nchar(10), N''      "fontSize": 24,'', nchar(13), nchar(10), N''      "fontFamily": "Lalezar",'', nchar(13), nchar(10), N''      "direction": "rtl",'', nchar(13), nchar(10), N''      "curved": true,'', nchar(13), nchar(10), N''      "fill": "#f5edce",'', nchar(13), nchar(10), N''      "halo": "#374c45"'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "label2",'', nchar(13), nchar(10), N''      "text": "جنگل زمرد",'', nchar(13), nchar(10), N''      "x": 740,'', nchar(13), nchar(10), N''      "y": 325,'', nchar(13), nchar(10), N''      "fontSize": 24,'', nchar(13), nchar(10), N''      "fontFamily": "Lalezar",'', nchar(13), nchar(10), N''      "direction": "rtl",'', CONCAT(CAST(nchar(13) AS nvarchar(max)), nchar(10), N''      "curved": false,'', nchar(13), nchar(10), N''      "fill": "#f5edce",'', nchar(13), nchar(10), N''      "halo": "#374c45"'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "label3",'', nchar(13), nchar(10), N''      "text": "دژ آفتاب",'', nchar(13), nchar(10), N''      "x": 845,'', nchar(13), nchar(10), N''      "y": 365,'', nchar(13), nchar(10), N''      "fontSize": 24,'', nchar(13), nchar(10), N''      "fontFamily": "Lalezar",'', nchar(13), nchar(10), N''      "direction": "rtl",'', nchar(13), nchar(10), N''      "curved": false,'', nchar(13), nchar(10), N''      "fill": "#f5edce",'', nchar(13), nchar(10), N''      "halo": "#374c45"'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "label4",'', nchar(13), nchar(10), N''      "text": "بندر مهتاب",'', nchar(13), nchar(10), N''      "x": 900,'', nchar(13), nchar(10), N''      "y": 450,'', nchar(13), nchar(10), N''      "fontSize": 22,'', nchar(13), nchar(10), N''      "fontFamily": "Lalezar",'', nchar(13), nchar(10), N''      "direction": "rtl",'', nchar(13), nchar(10), N''      "curved": false,'', nchar(13), nchar(10), N''      "fill": "#f5edce",'', nchar(13), nchar(10), N''      "halo": "#374c45"'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "id": "label5",'', nchar(13), nchar(10), N''      "text": "جزیرهٔ کهربا",'', nchar(13), nchar(10), N''      "x": 310,'', nchar(13), nchar(10), N''      "y": 430,'', nchar(13), nchar(10), N''      "fontSize": 30,'', nchar(13), nchar(10), N''      "fontFamily": "Lalezar",'', nchar(13), nchar(10), N''      "direction": "rtl",'', nchar(13), nchar(10), N''      "curved": true,'', nchar(13), nchar(10), N''      "fill": "#f5edce",'', nchar(13), nchar(10), N''      "halo": "#374c45"'', nchar(13), nchar(10), N''    }'', nchar(13), nchar(10), N''  ],'', nchar(13), nchar(10), N''  "landmassStrokes": ['', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "points": ['', nchar(13), nchar(10), N''        {'', nchar(13), nchar(10), N''          "x": 710,'', nchar(13), nchar(10), N''          "y": 205'', nchar(13), nchar(10), N''        },'', nchar(13), nchar(10), N''        {'', nchar(13), nchar(10), N''          "x": 795,'', nchar(13), nchar(10), N''          "y": 220'', nchar(13), nchar(10), N''        },'', nchar(13), nchar(10), N''        {'', nchar(13), nchar(10), N''          "x": 820,'', nchar(13), nchar(10), N''          "y": 300'', nchar(13), nchar(10), N''        },'', nchar(13), nchar(10), N''        {'', nchar(13), nchar(10), N''          "x": 790,'', nchar(13), nchar(10), N''          "y": 365'', nchar(13), nchar(10), N''        },'', nchar(13), nchar(10), N''        {'', nchar(13), nchar(10), N''          "x": 825,'', nchar(13), nchar(10), N''          "y": 390'', nchar(13), nchar(10), N''        }'', nchar(13), nchar(10), N''      ],'', nchar(13), nchar(10), N''      "radius": 100,'', nchar(13), nchar(10), N''      "roughness": 0.13,'', nchar(13), nchar(10), N''      "mode": "add",'', nchar(13), nchar(10), N''      "seed": 312'', nchar(13), nchar(10), N''    },'', nchar(13), nchar(10), N''    {'', nchar(13), nchar(10), N''      "points": ['', nchar(13), nchar(10), N''        {'', nchar(13), nchar(10), N''          "x": 295,'', nchar(13), nchar(10), N''          "y": 345'', nchar(13), nchar(10), N''        },'', nchar(13), nchar(10), N''        {'', nchar(13), nchar(10), N''          "x": 335,'', nchar(13), nchar(10), N''          "y": 385'', nchar(13), nchar(10), N''        },'', nchar(13), nchar(10), N''        {'', nchar(13), nchar(10), N''          "x": 320,'', nchar(13), nchar(10), N''          "y": 450'', nchar(13), nchar(10), N''        }'', nchar(13), CONCAT(CAST(nchar(10) AS nvarchar(max)), N''      ],'', nchar(13), nchar(10), N''      "radius": 103,'', nchar(13), nchar(10), N''      "roughness": 0.16,'', nchar(13), nchar(10), N''      "mode": "add",'', nchar(13), nchar(10), N''      "seed": 718'', nchar(13), nchar(10), N''    }'', nchar(13), nchar(10), N''  ]'', nchar(13), nchar(10), N''}''))))))
    WHERE [Id] = ''40000000-0000-0000-0000-000000000001'';
    SELECT @@ROWCOUNT');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261115094710_OrganicStarterLandmass'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261115094710_OrganicStarterLandmass', N'9.0.11');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261120201653_IllustratedStampLibrary'
)
BEGIN
    EXEC(N'UPDATE [Assets] SET [Category] = N''civilization'', [NameFa] = N''دژ''
    WHERE [Id] = ''30000000-0000-0000-0000-000000000001'';
    SELECT @@ROWCOUNT');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261120201653_IllustratedStampLibrary'
)
BEGIN
    EXEC(N'UPDATE [Assets] SET [Category] = N''civilization''
    WHERE [Id] = ''30000000-0000-0000-0000-000000000002'';
    SELECT @@ROWCOUNT');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261120201653_IllustratedStampLibrary'
)
BEGIN
    EXEC(N'UPDATE [Assets] SET [Category] = N''civilization''
    WHERE [Id] = ''30000000-0000-0000-0000-000000000003'';
    SELECT @@ROWCOUNT');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261120201653_IllustratedStampLibrary'
)
BEGIN
    EXEC(N'UPDATE [Assets] SET [Category] = N''nature''
    WHERE [Id] = ''30000000-0000-0000-0000-000000000005'';
    SELECT @@ROWCOUNT');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261120201653_IllustratedStampLibrary'
)
BEGIN
    EXEC(N'UPDATE [Assets] SET [Category] = N''nature''
    WHERE [Id] = ''30000000-0000-0000-0000-000000000006'';
    SELECT @@ROWCOUNT');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261120201653_IllustratedStampLibrary'
)
BEGIN
    EXEC(N'UPDATE [Assets] SET [Category] = N''cartography'', [NameFa] = N''کشتی بادبانی''
    WHERE [Id] = ''30000000-0000-0000-0000-000000000007'';
    SELECT @@ROWCOUNT');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261120201653_IllustratedStampLibrary'
)
BEGIN
    EXEC(N'UPDATE [Assets] SET [Category] = N''cartography'', [NameFa] = N''قطب‌نمای آراسته''
    WHERE [Id] = ''30000000-0000-0000-0000-000000000008'';
    SELECT @@ROWCOUNT');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261120201653_IllustratedStampLibrary'
)
BEGIN
    EXEC(N'UPDATE [Assets] SET [Category] = N''cartography'', [NameFa] = N''مار دریایی''
    WHERE [Id] = ''30000000-0000-0000-0000-000000000009'';
    SELECT @@ROWCOUNT');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261120201653_IllustratedStampLibrary'
)
BEGIN
    EXEC(N'UPDATE [Assets] SET [Category] = N''cartography'', [NameFa] = N''نشان نقشه''
    WHERE [Id] = ''30000000-0000-0000-0000-000000000010'';
    SELECT @@ROWCOUNT');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261120201653_IllustratedStampLibrary'
)
BEGIN
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Category', N'DefaultScale', N'IsPremium', N'NameFa', N'PackId', N'SvgUrl') AND [object_id] = OBJECT_ID(N'[Assets]'))
        SET IDENTITY_INSERT [Assets] ON;
    EXEC(N'INSERT INTO [Assets] ([Id], [Category], [DefaultScale], [IsPremium], [NameFa], [PackId], [SvgUrl])
    VALUES (''30000000-0000-0000-0000-000000000011'', N''terrain'', 1.0E0, CAST(0 AS bit), N''قلهٔ بلند'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/peak.svg''),
    (''30000000-0000-0000-0000-000000000012'', N''terrain'', 1.0E0, CAST(0 AS bit), N''رشته‌کوه برفی'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/snow-range.svg''),
    (''30000000-0000-0000-0000-000000000013'', N''terrain'', 1.0E0, CAST(0 AS bit), N''صخره‌های دندانه‌دار'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/crags.svg''),
    (''30000000-0000-0000-0000-000000000014'', N''terrain'', 1.0E0, CAST(0 AS bit), N''تپه‌های غلتان'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/hills.svg''),
    (''30000000-0000-0000-0000-000000000015'', N''terrain'', 1.0E0, CAST(0 AS bit), N''آتشفشان'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/volcano.svg''),
    (''30000000-0000-0000-0000-000000000016'', N''terrain'', 1.0E0, CAST(0 AS bit), N''فلات صخره‌ای'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/mesa.svg''),
    (''30000000-0000-0000-0000-000000000017'', N''terrain'', 1.0E0, CAST(0 AS bit), N''پرتگاه'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/cliff.svg''),
    (''30000000-0000-0000-0000-000000000018'', N''nature'', 1.0E0, CAST(0 AS bit), N''بیشهٔ کاج'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/pine-cluster.svg''),
    (''30000000-0000-0000-0000-000000000019'', N''nature'', 1.0E0, CAST(0 AS bit), N''جنگل پهن‌برگ'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/broadleaf-forest.svg''),
    (''30000000-0000-0000-0000-000000000020'', N''nature'', 1.0E0, CAST(0 AS bit), N''درختان خشکیده'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/dead-trees.svg''),
    (''30000000-0000-0000-0000-000000000021'', N''nature'', 1.0E0, CAST(0 AS bit), N''واحهٔ نخل'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/oasis.svg''),
    (''30000000-0000-0000-0000-000000000022'', N''nature'', 1.0E0, CAST(0 AS bit), N''مرداب'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/marsh.svg''),
    (''30000000-0000-0000-0000-000000000023'', N''nature'', 1.0E0, CAST(0 AS bit), N''نی‌زار'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/reeds.svg''),
    (''30000000-0000-0000-0000-000000000024'', N''civilization'', 1.0E0, CAST(0 AS bit), N''پایتخت حصاردار'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/capital.svg''),
    (''30000000-0000-0000-0000-000000000025'', N''civilization'', 1.0E0, CAST(0 AS bit), N''برج دیده‌بانی'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/watchtower.svg''),
    (''30000000-0000-0000-0000-000000000026'', N''civilization'', 1.0E0, CAST(0 AS bit), N''ویرانهٔ باستانی'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/ruins.svg''),
    (''30000000-0000-0000-0000-000000000027'', N''civilization'', 1.0E0, CAST(0 AS bit), N''پل سنگی'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/bridge.svg''),
    (''30000000-0000-0000-0000-000000000028'', N''civilization'', 1.0E0, CAST(0 AS bit), N''فانوس دریایی'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/lighthouse.svg''),
    (''30000000-0000-0000-0000-000000000029'', N''civilization'', 1.0E0, CAST(0 AS bit), N''اردوی کوچ‌نشینان'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/nomad-camp.svg''),
    (''30000000-0000-0000-0000-000000000030'', N''civilization'', 1.0E0, CAST(0 AS bit), N''آسیاب بادی'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/windmill.svg''),
    (''30000000-0000-0000-0000-000000000031'', N''civilization'', 1.0E0, CAST(0 AS bit), N''نیایشگاه'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/shrine.svg''),
    (''30000000-0000-0000-0000-000000000032'', N''cartography'', 1.0E0, CAST(0 AS bit), N''قطب‌نمای ساده'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/simple-compass.svg''),
    (''30000000-0000-0000-0000-000000000033'', N''cartography'', 1.0E0, CAST(0 AS bit), N''موج دریا'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/wave-lines.svg''),
    (''30000000-0000-0000-0000-000000000034'', N''cartography'', 1.0E0, CAST(0 AS bit), N''کتیبهٔ طوماری'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/scroll-banner.svg''),
    (''30000000-0000-0000-0000-000000000035'', N''cartography'', 1.0E0, CAST(0 AS bit), N''نهنگ'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/whale.svg''),
    (''30000000-0000-0000-0000-000000000036'', N''cartography'', 1.0E0, CAST(0 AS bit), N''لنگر'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/anchor.svg'')');
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Category', N'DefaultScale', N'IsPremium', N'NameFa', N'PackId', N'SvgUrl') AND [object_id] = OBJECT_ID(N'[Assets]'))
        SET IDENTITY_INSERT [Assets] OFF;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261120201653_IllustratedStampLibrary'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261120201653_IllustratedStampLibrary', N'9.0.11');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261120203100_DetailedStampLibrary'
)
BEGIN
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Category', N'DefaultScale', N'IsPremium', N'NameFa', N'PackId', N'SvgUrl') AND [object_id] = OBJECT_ID(N'[Assets]'))
        SET IDENTITY_INSERT [Assets] ON;
    EXEC(N'INSERT INTO [Assets] ([Id], [Category], [DefaultScale], [IsPremium], [NameFa], [PackId], [SvgUrl])
    VALUES (''30000000-0000-0000-0000-000000000037'', N''detailed'', 1.0E0, CAST(0 AS bit), N''ارگ کوهستان'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/high-citadel.svg''),
    (''30000000-0000-0000-0000-000000000038'', N''detailed'', 1.0E0, CAST(0 AS bit), N''رصدخانهٔ گنبدی'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/domed-observatory.svg''),
    (''30000000-0000-0000-0000-000000000039'', N''detailed'', 1.0E0, CAST(0 AS bit), N''آسیاب آبی'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/river-mill.svg''),
    (''30000000-0000-0000-0000-000000000040'', N''detailed'', 1.0E0, CAST(0 AS bit), N''صومعهٔ پرتگاه'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/cliff-monastery.svg''),
    (''30000000-0000-0000-0000-000000000041'', N''detailed'', 1.0E0, CAST(0 AS bit), N''کاروانسرای شاهی'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/royal-caravanserai.svg''),
    (''30000000-0000-0000-0000-000000000042'', N''detailed'', 1.0E0, CAST(0 AS bit), N''پرستشگاه غرق‌شده'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/sunken-temple.svg''),
    (''30000000-0000-0000-0000-000000000043'', N''detailed'', 1.0E0, CAST(0 AS bit), N''آب‌گذر سنگی'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/stone-aqueduct.svg''),
    (''30000000-0000-0000-0000-000000000044'', N''detailed'', 1.0E0, CAST(0 AS bit), N''بازار بزرگ'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/grand-bazaar.svg''),
    (''30000000-0000-0000-0000-000000000045'', N''detailed'', 1.0E0, CAST(0 AS bit), N''بندر حصاردار'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/fortified-harbor.svg''),
    (''30000000-0000-0000-0000-000000000046'', N''detailed'', 1.0E0, CAST(0 AS bit), N''دروازهٔ دوبرج'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/twin-gate.svg''),
    (''30000000-0000-0000-0000-000000000047'', N''detailed'', 1.0E0, CAST(0 AS bit), N''ویرانه‌های پلکانی'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/terraced-ruins.svg''),
    (''30000000-0000-0000-0000-000000000048'', N''detailed'', 1.0E0, CAST(0 AS bit), N''سنگ‌های برافراشته'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/standing-stones.svg''),
    (''30000000-0000-0000-0000-000000000049'', N''detailed'', 1.0E0, CAST(0 AS bit), N''بلوط کهنسال'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/ancient-oak.svg''),
    (''30000000-0000-0000-0000-000000000050'', N''detailed'', 1.0E0, CAST(0 AS bit), N''درهٔ آبشار'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/waterfall-gorge.svg''),
    (''30000000-0000-0000-0000-000000000051'', N''detailed'', 1.0E0, CAST(0 AS bit), N''غار بلور'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/crystal-cavern.svg''),
    (''30000000-0000-0000-0000-000000000052'', N''detailed'', 1.0E0, CAST(0 AS bit), N''یخچال کوهستانی'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/glacier.svg''),
    (''30000000-0000-0000-0000-000000000053'', N''detailed'', 1.0E0, CAST(0 AS bit), N''نیایشگاه جزیره'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/island-sanctuary.svg''),
    (''30000000-0000-0000-0000-000000000054'', N''detailed'', 1.0E0, CAST(0 AS bit), N''ناوگان بازرگانی'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/merchant-fleet.svg''),
    (''30000000-0000-0000-0000-000000000055'', N''detailed'', 1.0E0, CAST(0 AS bit), N''اژدهای دریا'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/sea-dragon.svg''),
    (''30000000-0000-0000-0000-000000000056'', N''detailed'', 1.0E0, CAST(0 AS bit), N''اسطرلاب حلقوی'', ''20000000-0000-0000-0000-000000000001'', N''/assets/starter/armillary-sphere.svg'')');
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Category', N'DefaultScale', N'IsPremium', N'NameFa', N'PackId', N'SvgUrl') AND [object_id] = OBJECT_ID(N'[Assets]'))
        SET IDENTITY_INSERT [Assets] OFF;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261120203100_DetailedStampLibrary'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261120203100_DetailedStampLibrary', N'9.0.11');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261120203620_HandInkedStampLibrary'
)
BEGIN
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Category', N'DefaultScale', N'IsPremium', N'NameFa', N'PackId', N'SvgUrl') AND [object_id] = OBJECT_ID(N'[Assets]'))
        SET IDENTITY_INSERT [Assets] ON;
    EXEC(N'INSERT INTO [Assets] ([Id], [Category], [DefaultScale], [IsPremium], [NameFa], [PackId], [SvgUrl])
    VALUES (''30000000-0000-0000-0000-000000000057'', N''hand-inked'', 1.0E0, CAST(0 AS bit), N''طاق سنگی'', ''20000000-0000-0000-0000-000000000001'', N''/assets/hand-inked/ink-arch.png''),
    (''30000000-0000-0000-0000-000000000058'', N''hand-inked'', 1.0E0, CAST(0 AS bit), N''برج نگهبانی'', ''20000000-0000-0000-0000-000000000001'', N''/assets/hand-inked/ink-watchtower.png''),
    (''30000000-0000-0000-0000-000000000059'', N''hand-inked'', 1.0E0, CAST(0 AS bit), N''زیارتگاه گنبدی'', ''20000000-0000-0000-0000-000000000001'', N''/assets/hand-inked/ink-shrine.png''),
    (''30000000-0000-0000-0000-000000000060'', N''hand-inked'', 1.0E0, CAST(0 AS bit), N''پل قوسی'', ''20000000-0000-0000-0000-000000000001'', N''/assets/hand-inked/ink-bridge.png''),
    (''30000000-0000-0000-0000-000000000061'', N''hand-inked'', 1.0E0, CAST(0 AS bit), N''چادرهای کوچ'', ''20000000-0000-0000-0000-000000000001'', N''/assets/hand-inked/ink-camp.png''),
    (''30000000-0000-0000-0000-000000000062'', N''hand-inked'', 1.0E0, CAST(0 AS bit), N''آسیاب کنار رود'', ''20000000-0000-0000-0000-000000000001'', N''/assets/hand-inked/ink-mill.png''),
    (''30000000-0000-0000-0000-000000000063'', N''hand-inked'', 1.0E0, CAST(0 AS bit), N''اسکلهٔ کوچک'', ''20000000-0000-0000-0000-000000000001'', N''/assets/hand-inked/ink-port.png''),
    (''30000000-0000-0000-0000-000000000064'', N''hand-inked'', 1.0E0, CAST(0 AS bit), N''فانوس ساحلی'', ''20000000-0000-0000-0000-000000000001'', N''/assets/hand-inked/ink-lighthouse.png''),
    (''30000000-0000-0000-0000-000000000065'', N''hand-inked'', 1.0E0, CAST(0 AS bit), N''دروازهٔ سنگی'', ''20000000-0000-0000-0000-000000000001'', N''/assets/hand-inked/ink-gate.png''),
    (''30000000-0000-0000-0000-000000000066'', N''hand-inked'', 1.0E0, CAST(0 AS bit), N''قایق بادبانی'', ''20000000-0000-0000-0000-000000000001'', N''/assets/hand-inked/ink-sailboat.png''),
    (''30000000-0000-0000-0000-000000000067'', N''hand-inked'', 1.0E0, CAST(0 AS bit), N''کاج‌های کوهستان'', ''20000000-0000-0000-0000-000000000001'', N''/assets/hand-inked/ink-pines.png''),
    (''30000000-0000-0000-0000-000000000068'', N''hand-inked'', 1.0E0, CAST(0 AS bit), N''بلوط پیر'', ''20000000-0000-0000-0000-000000000001'', N''/assets/hand-inked/ink-oak.png''),
    (''30000000-0000-0000-0000-000000000069'', N''hand-inked'', 1.0E0, CAST(0 AS bit), N''نخلستان کوچک'', ''20000000-0000-0000-0000-000000000001'', N''/assets/hand-inked/ink-palms.png''),
    (''30000000-0000-0000-0000-000000000070'', N''hand-inked'', 1.0E0, CAST(0 AS bit), N''سنگ‌های ایستاده'', ''20000000-0000-0000-0000-000000000001'', N''/assets/hand-inked/ink-megalith.png''),
    (''30000000-0000-0000-0000-000000000071'', N''hand-inked'', 1.0E0, CAST(0 AS bit), N''قلهٔ برفی'', ''20000000-0000-0000-0000-000000000001'', N''/assets/hand-inked/ink-peak.png''),
    (''30000000-0000-0000-0000-000000000072'', N''hand-inked'', 1.0E0, CAST(0 AS bit), N''آبشار صخره‌ای'', ''20000000-0000-0000-0000-000000000001'', N''/assets/hand-inked/ink-falls.png''),
    (''30000000-0000-0000-0000-000000000073'', N''hand-inked'', 1.0E0, CAST(0 AS bit), N''خوشهٔ بلور'', ''20000000-0000-0000-0000-000000000001'', N''/assets/hand-inked/ink-crystals.png''),
    (''30000000-0000-0000-0000-000000000074'', N''hand-inked'', 1.0E0, CAST(0 AS bit), N''صخرهٔ لایه‌لایه'', ''20000000-0000-0000-0000-000000000001'', N''/assets/hand-inked/ink-cliff.png''),
    (''30000000-0000-0000-0000-000000000075'', N''hand-inked'', 1.0E0, CAST(0 AS bit), N''نهنگ آبی'', ''20000000-0000-0000-0000-000000000001'', N''/assets/hand-inked/ink-whale.png''),
    (''30000000-0000-0000-0000-000000000076'', N''hand-inked'', 1.0E0, CAST(0 AS bit), N''گل قطب‌نما'', ''20000000-0000-0000-0000-000000000001'', N''/assets/hand-inked/ink-compass.png'')');
    IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Category', N'DefaultScale', N'IsPremium', N'NameFa', N'PackId', N'SvgUrl') AND [object_id] = OBJECT_ID(N'[Assets]'))
        SET IDENTITY_INSERT [Assets] OFF;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261120203620_HandInkedStampLibrary'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261120203620_HandInkedStampLibrary', N'9.0.11');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261122134619_MapIllustrations'
)
BEGIN
    CREATE TABLE [MapIllustrations] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [MapId] uniqueidentifier NOT NULL,
        [Provider] nvarchar(16) NOT NULL,
        [Style] nvarchar(24) NOT NULL,
        [Prompt] nvarchar(max) NOT NULL,
        [StoredFile] nvarchar(80) NOT NULL,
        [ContentType] nvarchar(32) NOT NULL,
        [Width] int NOT NULL,
        [Height] int NOT NULL,
        [CreatedAt] datetimeoffset NOT NULL,
        CONSTRAINT [PK_MapIllustrations] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_Illustrations_Provider] CHECK ([Provider] IN ('openai','gemini')),
        CONSTRAINT [CK_Illustrations_Size] CHECK ([Width] > 0 AND [Height] > 0),
        CONSTRAINT [CK_Illustrations_Style] CHECK ([Style] IN ('storybook','atlas','painted')),
        CONSTRAINT [FK_MapIllustrations_Maps_MapId] FOREIGN KEY ([MapId]) REFERENCES [Maps] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_MapIllustrations_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261122134619_MapIllustrations'
)
BEGIN
    CREATE INDEX [IX_MapIllustrations_MapId] ON [MapIllustrations] ([MapId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261122134619_MapIllustrations'
)
BEGIN
    CREATE INDEX [IX_MapIllustrations_UserId_CreatedAt] ON [MapIllustrations] ([UserId], [CreatedAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261122134619_MapIllustrations'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261122134619_MapIllustrations', N'9.0.11');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261122135313_GrokIllustrations'
)
BEGIN
    ALTER TABLE [MapIllustrations] DROP CONSTRAINT [CK_Illustrations_Provider];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261122135313_GrokIllustrations'
)
BEGIN
    EXEC(N'ALTER TABLE [MapIllustrations] ADD CONSTRAINT [CK_Illustrations_Provider] CHECK ([Provider] IN (''openai'',''gemini'',''grok''))');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261122135313_GrokIllustrations'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261122135313_GrokIllustrations', N'9.0.11');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261122204954_TreasureChronicleStyles'
)
BEGIN
    ALTER TABLE [MapIllustrations] DROP CONSTRAINT [CK_Illustrations_Style];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261122204954_TreasureChronicleStyles'
)
BEGIN
    EXEC(N'ALTER TABLE [MapIllustrations] ADD CONSTRAINT [CK_Illustrations_Style] CHECK ([Style] IN (''storybook'',''atlas'',''painted'',''treasure'',''chronicle''))');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261122204954_TreasureChronicleStyles'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261122204954_TreasureChronicleStyles', N'9.0.11');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123104012_WorldEncyclopedia'
)
BEGIN
    ALTER TABLE [Maps] ADD [WorldId] uniqueidentifier NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123104012_WorldEncyclopedia'
)
BEGIN
    CREATE TABLE [Worlds] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [Name] nvarchar(160) NOT NULL,
        [Version] rowversion NOT NULL,
        CONSTRAINT [PK_Worlds] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Worlds_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123104012_WorldEncyclopedia'
)
BEGIN
    CREATE TABLE [Places] (
        [Id] uniqueidentifier NOT NULL,
        [WorldId] uniqueidentifier NOT NULL,
        [Name] nvarchar(160) NOT NULL,
        [Aliases] nvarchar(max) NOT NULL,
        [Kind] nvarchar(16) NOT NULL,
        [Notes] nvarchar(max) NOT NULL,
        [Version] rowversion NOT NULL,
        CONSTRAINT [PK_Places] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Places_Worlds_WorldId] FOREIGN KEY ([WorldId]) REFERENCES [Worlds] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123104012_WorldEncyclopedia'
)
BEGIN
    CREATE TABLE [PlaceMapLinks] (
        [Id] uniqueidentifier NOT NULL,
        [PlaceId] uniqueidentifier NOT NULL,
        [MapId] uniqueidentifier NOT NULL,
        [FeatureKind] nvarchar(8) NOT NULL,
        [FeatureId] nvarchar(240) COLLATE Latin1_General_100_BIN2 NOT NULL,
        CONSTRAINT [PK_PlaceMapLinks] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_PlaceMapLinks_Maps_MapId] FOREIGN KEY ([MapId]) REFERENCES [Maps] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_PlaceMapLinks_Places_PlaceId] FOREIGN KEY ([PlaceId]) REFERENCES [Places] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123104012_WorldEncyclopedia'
)
BEGIN
    CREATE INDEX [IX_Maps_WorldId] ON [Maps] ([WorldId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123104012_WorldEncyclopedia'
)
BEGIN
    CREATE UNIQUE INDEX [IX_PlaceMapLinks_MapId_FeatureKind_FeatureId] ON [PlaceMapLinks] ([MapId], [FeatureKind], [FeatureId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123104012_WorldEncyclopedia'
)
BEGIN
    CREATE INDEX [IX_PlaceMapLinks_PlaceId] ON [PlaceMapLinks] ([PlaceId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123104012_WorldEncyclopedia'
)
BEGIN
    CREATE INDEX [IX_Places_WorldId] ON [Places] ([WorldId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123104012_WorldEncyclopedia'
)
BEGIN
    CREATE INDEX [IX_Worlds_UserId] ON [Worlds] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123104012_WorldEncyclopedia'
)
BEGIN
    ALTER TABLE [Maps] ADD CONSTRAINT [FK_Maps_Worlds_WorldId] FOREIGN KEY ([WorldId]) REFERENCES [Worlds] ([Id]) ON DELETE NO ACTION;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123104012_WorldEncyclopedia'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261123104012_WorldEncyclopedia', N'9.0.11');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123130052_CharactersAndFactions'
)
BEGIN
    CREATE TABLE [Characters] (
        [Id] uniqueidentifier NOT NULL,
        [WorldId] uniqueidentifier NOT NULL,
        [HomePlaceId] uniqueidentifier NULL,
        [Name] nvarchar(160) NOT NULL,
        [Aliases] nvarchar(max) NOT NULL,
        [Summary] nvarchar(240) NOT NULL,
        [Notes] nvarchar(max) NOT NULL,
        [UpdatedAt] datetimeoffset NOT NULL,
        [Version] rowversion NOT NULL,
        CONSTRAINT [PK_Characters] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Characters_Places_HomePlaceId] FOREIGN KEY ([HomePlaceId]) REFERENCES [Places] ([Id]) ON DELETE SET NULL,
        CONSTRAINT [FK_Characters_Worlds_WorldId] FOREIGN KEY ([WorldId]) REFERENCES [Worlds] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123130052_CharactersAndFactions'
)
BEGIN
    CREATE TABLE [Factions] (
        [Id] uniqueidentifier NOT NULL,
        [WorldId] uniqueidentifier NOT NULL,
        [BasePlaceId] uniqueidentifier NULL,
        [Name] nvarchar(160) NOT NULL,
        [Aliases] nvarchar(max) NOT NULL,
        [Summary] nvarchar(240) NOT NULL,
        [Notes] nvarchar(max) NOT NULL,
        [Version] rowversion NOT NULL,
        CONSTRAINT [PK_Factions] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Factions_Places_BasePlaceId] FOREIGN KEY ([BasePlaceId]) REFERENCES [Places] ([Id]) ON DELETE SET NULL,
        CONSTRAINT [FK_Factions_Worlds_WorldId] FOREIGN KEY ([WorldId]) REFERENCES [Worlds] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123130052_CharactersAndFactions'
)
BEGIN
    CREATE TABLE [FactionMemberships] (
        [CharacterId] uniqueidentifier NOT NULL,
        [FactionId] uniqueidentifier NOT NULL,
        [Role] nvarchar(160) NOT NULL,
        CONSTRAINT [PK_FactionMemberships] PRIMARY KEY ([CharacterId], [FactionId]),
        CONSTRAINT [FK_FactionMemberships_Characters_CharacterId] FOREIGN KEY ([CharacterId]) REFERENCES [Characters] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_FactionMemberships_Factions_FactionId] FOREIGN KEY ([FactionId]) REFERENCES [Factions] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123130052_CharactersAndFactions'
)
BEGIN
    CREATE INDEX [IX_Characters_HomePlaceId] ON [Characters] ([HomePlaceId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123130052_CharactersAndFactions'
)
BEGIN
    CREATE INDEX [IX_Characters_WorldId_Name] ON [Characters] ([WorldId], [Name]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123130052_CharactersAndFactions'
)
BEGIN
    CREATE INDEX [IX_FactionMemberships_FactionId] ON [FactionMemberships] ([FactionId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123130052_CharactersAndFactions'
)
BEGIN
    CREATE INDEX [IX_Factions_BasePlaceId] ON [Factions] ([BasePlaceId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123130052_CharactersAndFactions'
)
BEGIN
    CREATE INDEX [IX_Factions_WorldId_Name] ON [Factions] ([WorldId], [Name]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123130052_CharactersAndFactions'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261123130052_CharactersAndFactions', N'9.0.11');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123134734_ConnectedLore'
)
BEGIN
    ALTER TABLE [Places] ADD [AttributesJson] nvarchar(max) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123134734_ConnectedLore'
)
BEGIN
    ALTER TABLE [Places] ADD [AvatarUrl] nvarchar(500) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123134734_ConnectedLore'
)
BEGIN
    ALTER TABLE [Places] ADD [ContentJson] nvarchar(max) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123134734_ConnectedLore'
)
BEGIN
    ALTER TABLE [Places] ADD [Summary] nvarchar(500) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123134734_ConnectedLore'
)
BEGIN
    DECLARE @var sysname;
    SELECT @var = [d].[name]
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[Factions]') AND [c].[name] = N'Summary');
    IF @var IS NOT NULL EXEC(N'ALTER TABLE [Factions] DROP CONSTRAINT [' + @var + '];');
    ALTER TABLE [Factions] ALTER COLUMN [Summary] nvarchar(500) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123134734_ConnectedLore'
)
BEGIN
    ALTER TABLE [Factions] ADD [AttributesJson] nvarchar(max) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123134734_ConnectedLore'
)
BEGIN
    ALTER TABLE [Factions] ADD [AvatarUrl] nvarchar(500) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123134734_ConnectedLore'
)
BEGIN
    ALTER TABLE [Factions] ADD [ContentJson] nvarchar(max) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123134734_ConnectedLore'
)
BEGIN
    DECLARE @var1 sysname;
    SELECT @var1 = [d].[name]
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[Characters]') AND [c].[name] = N'Summary');
    IF @var1 IS NOT NULL EXEC(N'ALTER TABLE [Characters] DROP CONSTRAINT [' + @var1 + '];');
    ALTER TABLE [Characters] ALTER COLUMN [Summary] nvarchar(500) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123134734_ConnectedLore'
)
BEGIN
    ALTER TABLE [Characters] ADD [AttributesJson] nvarchar(max) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123134734_ConnectedLore'
)
BEGIN
    ALTER TABLE [Characters] ADD [AvatarUrl] nvarchar(500) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123134734_ConnectedLore'
)
BEGIN
    ALTER TABLE [Characters] ADD [ContentJson] nvarchar(max) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123134734_ConnectedLore'
)
BEGIN
    CREATE TABLE [EntityMentions] (
        [Id] uniqueidentifier NOT NULL,
        [WorldId] uniqueidentifier NOT NULL,
        [SourceType] int NOT NULL,
        [SourceId] uniqueidentifier NOT NULL,
        [TargetType] int NOT NULL,
        [TargetId] uniqueidentifier NOT NULL,
        [Snippet] nvarchar(128) NOT NULL,
        CONSTRAINT [PK_EntityMentions] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_EntityMentions_Worlds_WorldId] FOREIGN KEY ([WorldId]) REFERENCES [Worlds] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123134734_ConnectedLore'
)
BEGIN
    CREATE TABLE [EntityRelations] (
        [Id] uniqueidentifier NOT NULL,
        [WorldId] uniqueidentifier NOT NULL,
        [SourceType] int NOT NULL,
        [SourceId] uniqueidentifier NOT NULL,
        [TargetType] int NOT NULL,
        [TargetId] uniqueidentifier NOT NULL,
        [RelationType] nvarchar(40) NOT NULL,
        [Label] nvarchar(160) NOT NULL,
        [IsBidirectional] bit NOT NULL,
        [Notes] nvarchar(2000) NOT NULL,
        [IsActive] bit NOT NULL,
        CONSTRAINT [PK_EntityRelations] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_EntityRelations_Worlds_WorldId] FOREIGN KEY ([WorldId]) REFERENCES [Worlds] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123134734_ConnectedLore'
)
BEGIN
    CREATE INDEX [IX_EntityMentions_WorldId_SourceType_SourceId] ON [EntityMentions] ([WorldId], [SourceType], [SourceId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123134734_ConnectedLore'
)
BEGIN
    CREATE UNIQUE INDEX [IX_EntityMentions_WorldId_SourceType_SourceId_TargetType_TargetId] ON [EntityMentions] ([WorldId], [SourceType], [SourceId], [TargetType], [TargetId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123134734_ConnectedLore'
)
BEGIN
    CREATE INDEX [IX_EntityMentions_WorldId_TargetType_TargetId] ON [EntityMentions] ([WorldId], [TargetType], [TargetId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123134734_ConnectedLore'
)
BEGIN
    CREATE INDEX [IX_EntityRelations_WorldId_SourceType_SourceId] ON [EntityRelations] ([WorldId], [SourceType], [SourceId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123134734_ConnectedLore'
)
BEGIN
    CREATE INDEX [IX_EntityRelations_WorldId_TargetType_TargetId] ON [EntityRelations] ([WorldId], [TargetType], [TargetId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123134734_ConnectedLore'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261123134734_ConnectedLore', N'9.0.11');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123140527_LoreProfileSubtitles'
)
BEGIN
    ALTER TABLE [Factions] ADD [Subtitle] nvarchar(500) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123140527_LoreProfileSubtitles'
)
BEGIN
    ALTER TABLE [Characters] ADD [Subtitle] nvarchar(500) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123140527_LoreProfileSubtitles'
)
BEGIN
    EXEC(N'UPDATE [Characters] SET [Subtitle] = [Summary] WHERE [Summary] IS NOT NULL');
    EXEC(N'UPDATE [Factions] SET [Subtitle] = [Summary] WHERE [Summary] IS NOT NULL');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123140527_LoreProfileSubtitles'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261123140527_LoreProfileSubtitles', N'9.0.11');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123143238_LoreBoards'
)
BEGIN
    CREATE TABLE [LoreBoards] (
        [Id] uniqueidentifier NOT NULL,
        [WorldId] uniqueidentifier NOT NULL,
        [Title] nvarchar(200) NOT NULL,
        [Description] nvarchar(500) NULL,
        [ViewportJson] nvarchar(max) NULL,
        [IsDefault] bit NOT NULL,
        [IsActive] bit NOT NULL,
        CONSTRAINT [PK_LoreBoards] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_LoreBoards_Viewport] CHECK ([ViewportJson] IS NULL OR ISJSON([ViewportJson]) = 1),
        CONSTRAINT [FK_LoreBoards_Worlds_WorldId] FOREIGN KEY ([WorldId]) REFERENCES [Worlds] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123143238_LoreBoards'
)
BEGIN
    CREATE TABLE [LoreBoardNodes] (
        [Id] uniqueidentifier NOT NULL,
        [BoardId] uniqueidentifier NOT NULL,
        [NodeKind] int NOT NULL,
        [EntityType] int NULL,
        [EntityId] uniqueidentifier NULL,
        [X] float NOT NULL,
        [Y] float NOT NULL,
        [Width] float NULL,
        [Height] float NULL,
        [Color] nvarchar(32) NULL,
        [Text] nvarchar(max) NULL,
        [IsActive] bit NOT NULL,
        CONSTRAINT [PK_LoreBoardNodes] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_LoreBoardNodes_Kind] CHECK (([NodeKind] = 1 AND [EntityType] IS NOT NULL AND [EntityType] BETWEEN 1 AND 4 AND [EntityId] IS NOT NULL) OR ([NodeKind] IN (2, 3) AND [EntityType] IS NULL AND [EntityId] IS NULL)),
        CONSTRAINT [FK_LoreBoardNodes_LoreBoards_BoardId] FOREIGN KEY ([BoardId]) REFERENCES [LoreBoards] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123143238_LoreBoards'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_LoreBoardNodes_BoardId_EntityType_EntityId] ON [LoreBoardNodes] ([BoardId], [EntityType], [EntityId]) WHERE [IsActive] = 1 AND [EntityType] IS NOT NULL AND [EntityId] IS NOT NULL');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123143238_LoreBoards'
)
BEGIN
    CREATE INDEX [IX_LoreBoardNodes_BoardId_IsActive] ON [LoreBoardNodes] ([BoardId], [IsActive]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123143238_LoreBoards'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_LoreBoards_ActiveDefault] ON [LoreBoards] ([WorldId]) WHERE [IsActive] = 1 AND [IsDefault] = 1');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123143238_LoreBoards'
)
BEGIN
    CREATE INDEX [IX_LoreBoards_WorldId] ON [LoreBoards] ([WorldId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123143238_LoreBoards'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261123143238_LoreBoards', N'9.0.11');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123155609_TimelineAndStories'
)
BEGIN
    CREATE TABLE [Stories] (
        [Id] uniqueidentifier NOT NULL,
        [WorldId] uniqueidentifier NOT NULL,
        [Title] nvarchar(200) NOT NULL,
        [Synopsis] nvarchar(1000) NULL,
        [CoverUrl] nvarchar(500) NULL,
        [Status] nvarchar(32) NOT NULL,
        [IsActive] bit NOT NULL,
        [Version] rowversion NOT NULL,
        CONSTRAINT [PK_Stories] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_Stories_Status] CHECK ([Status] IN ('draft','in_progress','completed')),
        CONSTRAINT [FK_Stories_Worlds_WorldId] FOREIGN KEY ([WorldId]) REFERENCES [Worlds] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123155609_TimelineAndStories'
)
BEGIN
    CREATE TABLE [WorldEvents] (
        [Id] uniqueidentifier NOT NULL,
        [WorldId] uniqueidentifier NOT NULL,
        [Title] nvarchar(200) NOT NULL,
        [Summary] nvarchar(500) NULL,
        [ContentJson] nvarchar(max) NULL,
        [Era] nvarchar(100) NULL,
        [DateLabel] nvarchar(100) NULL,
        [SortOrder] float NOT NULL,
        [Category] nvarchar(50) NULL,
        [Color] nvarchar(32) NULL,
        [PlaceId] uniqueidentifier NULL,
        [IsActive] bit NOT NULL,
        [Version] rowversion NOT NULL,
        CONSTRAINT [PK_WorldEvents] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_WorldEvents_Category] CHECK ([Category] IS NULL OR [Category] IN ('battle','political','personal','myth','other')),
        CONSTRAINT [FK_WorldEvents_Places_PlaceId] FOREIGN KEY ([PlaceId]) REFERENCES [Places] ([Id]) ON DELETE SET NULL,
        CONSTRAINT [FK_WorldEvents_Worlds_WorldId] FOREIGN KEY ([WorldId]) REFERENCES [Worlds] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123155609_TimelineAndStories'
)
BEGIN
    CREATE TABLE [Chapters] (
        [Id] uniqueidentifier NOT NULL,
        [StoryId] uniqueidentifier NOT NULL,
        [WorldId] uniqueidentifier NOT NULL,
        [Title] nvarchar(200) NOT NULL,
        [OrderIndex] int NOT NULL,
        [Summary] nvarchar(500) NULL,
        [ContentJson] nvarchar(max) NULL,
        [WordCount] int NOT NULL,
        [PovCharacterId] uniqueidentifier NULL,
        [PlaceId] uniqueidentifier NULL,
        [TimelineEventId] uniqueidentifier NULL,
        [Status] nvarchar(32) NOT NULL,
        [IsActive] bit NOT NULL,
        [Version] rowversion NOT NULL,
        CONSTRAINT [PK_Chapters] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_Chapters_Status] CHECK ([Status] IN ('outline','draft','revised','final')),
        CONSTRAINT [FK_Chapters_Characters_PovCharacterId] FOREIGN KEY ([PovCharacterId]) REFERENCES [Characters] ([Id]) ON DELETE SET NULL,
        CONSTRAINT [FK_Chapters_Places_PlaceId] FOREIGN KEY ([PlaceId]) REFERENCES [Places] ([Id]) ON DELETE SET NULL,
        CONSTRAINT [FK_Chapters_Stories_StoryId] FOREIGN KEY ([StoryId]) REFERENCES [Stories] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Chapters_WorldEvents_TimelineEventId] FOREIGN KEY ([TimelineEventId]) REFERENCES [WorldEvents] ([Id]) ON DELETE SET NULL,
        CONSTRAINT [FK_Chapters_Worlds_WorldId] FOREIGN KEY ([WorldId]) REFERENCES [Worlds] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123155609_TimelineAndStories'
)
BEGIN
    CREATE TABLE [WorldEventParticipants] (
        [Id] uniqueidentifier NOT NULL,
        [EventId] uniqueidentifier NOT NULL,
        [EntityType] int NOT NULL,
        [EntityId] uniqueidentifier NOT NULL,
        [Role] nvarchar(100) NULL,
        [IsActive] bit NOT NULL,
        CONSTRAINT [PK_WorldEventParticipants] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_WorldEventParticipants_Type] CHECK ([EntityType] IN (2, 3)),
        CONSTRAINT [FK_WorldEventParticipants_WorldEvents_EventId] FOREIGN KEY ([EventId]) REFERENCES [WorldEvents] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123155609_TimelineAndStories'
)
BEGIN
    CREATE INDEX [IX_Chapters_PlaceId] ON [Chapters] ([PlaceId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123155609_TimelineAndStories'
)
BEGIN
    CREATE INDEX [IX_Chapters_PovCharacterId] ON [Chapters] ([PovCharacterId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123155609_TimelineAndStories'
)
BEGIN
    CREATE INDEX [IX_Chapters_StoryId_OrderIndex] ON [Chapters] ([StoryId], [OrderIndex]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123155609_TimelineAndStories'
)
BEGIN
    CREATE INDEX [IX_Chapters_TimelineEventId] ON [Chapters] ([TimelineEventId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123155609_TimelineAndStories'
)
BEGIN
    CREATE INDEX [IX_Chapters_WorldId_IsActive] ON [Chapters] ([WorldId], [IsActive]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123155609_TimelineAndStories'
)
BEGIN
    CREATE INDEX [IX_Stories_WorldId_IsActive] ON [Stories] ([WorldId], [IsActive]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123155609_TimelineAndStories'
)
BEGIN
    CREATE INDEX [IX_WorldEventParticipants_EntityType_EntityId] ON [WorldEventParticipants] ([EntityType], [EntityId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123155609_TimelineAndStories'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_WorldEventParticipants_EventId_EntityType_EntityId] ON [WorldEventParticipants] ([EventId], [EntityType], [EntityId]) WHERE [IsActive] = 1');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123155609_TimelineAndStories'
)
BEGIN
    CREATE INDEX [IX_WorldEvents_PlaceId] ON [WorldEvents] ([PlaceId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123155609_TimelineAndStories'
)
BEGIN
    CREATE INDEX [IX_WorldEvents_WorldId_IsActive] ON [WorldEvents] ([WorldId], [IsActive]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123155609_TimelineAndStories'
)
BEGIN
    CREATE INDEX [IX_WorldEvents_WorldId_PlaceId] ON [WorldEvents] ([WorldId], [PlaceId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123155609_TimelineAndStories'
)
BEGIN
    CREATE INDEX [IX_WorldEvents_WorldId_SortOrder] ON [WorldEvents] ([WorldId], [SortOrder]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123155609_TimelineAndStories'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261123155609_TimelineAndStories', N'9.0.11');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123160755_addNewEntities'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261123160755_addNewEntities', N'9.0.11');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123162046_addNewEntities2'
)
BEGIN
    CREATE TABLE [MapRoutes] (
        [Id] uniqueidentifier NOT NULL,
        [WorldId] uniqueidentifier NOT NULL,
        [MapId] uniqueidentifier NOT NULL,
        [Title] nvarchar(200) NOT NULL,
        [EntityType] int NULL,
        [EntityId] uniqueidentifier NULL,
        [StoryId] uniqueidentifier NULL,
        [Color] nvarchar(32) NOT NULL,
        [StrokeStyle] nvarchar(16) NOT NULL,
        [StartSortOrder] float NULL,
        [EndSortOrder] float NULL,
        [PointsJson] nvarchar(max) NOT NULL,
        [Notes] nvarchar(1000) NULL,
        [IsActive] bit NOT NULL,
        CONSTRAINT [PK_MapRoutes] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_MapRoutes_Entity] CHECK (([EntityType] IS NULL AND [EntityId] IS NULL) OR ([EntityType] IN (2, 3) AND [EntityId] IS NOT NULL)),
        CONSTRAINT [CK_MapRoutes_PointsJson] CHECK (ISJSON([PointsJson]) = 1),
        CONSTRAINT [CK_MapRoutes_StrokeStyle] CHECK ([StrokeStyle] IN ('solid','dashed','dotted')),
        CONSTRAINT [FK_MapRoutes_Maps_MapId] FOREIGN KEY ([MapId]) REFERENCES [Maps] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_MapRoutes_Stories_StoryId] FOREIGN KEY ([StoryId]) REFERENCES [Stories] ([Id]) ON DELETE SET NULL,
        CONSTRAINT [FK_MapRoutes_Worlds_WorldId] FOREIGN KEY ([WorldId]) REFERENCES [Worlds] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123162046_addNewEntities2'
)
BEGIN
    CREATE TABLE [MapStoryPins] (
        [Id] uniqueidentifier NOT NULL,
        [WorldId] uniqueidentifier NOT NULL,
        [MapId] uniqueidentifier NOT NULL,
        [PinType] int NOT NULL,
        [TargetId] uniqueidentifier NOT NULL,
        [X] float NOT NULL,
        [Y] float NOT NULL,
        [Color] nvarchar(32) NULL,
        [IsActive] bit NOT NULL,
        CONSTRAINT [PK_MapStoryPins] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_MapStoryPins_PinType] CHECK ([PinType] IN (5, 6)),
        CONSTRAINT [FK_MapStoryPins_Maps_MapId] FOREIGN KEY ([MapId]) REFERENCES [Maps] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_MapStoryPins_Worlds_WorldId] FOREIGN KEY ([WorldId]) REFERENCES [Worlds] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123162046_addNewEntities2'
)
BEGIN
    CREATE INDEX [IX_MapRoutes_MapId] ON [MapRoutes] ([MapId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123162046_addNewEntities2'
)
BEGIN
    CREATE INDEX [IX_MapRoutes_StoryId] ON [MapRoutes] ([StoryId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123162046_addNewEntities2'
)
BEGIN
    CREATE INDEX [IX_MapRoutes_WorldId_IsActive] ON [MapRoutes] ([WorldId], [IsActive]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123162046_addNewEntities2'
)
BEGIN
    CREATE INDEX [IX_MapStoryPins_MapId_PinType_TargetId] ON [MapStoryPins] ([MapId], [PinType], [TargetId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123162046_addNewEntities2'
)
BEGIN
    CREATE INDEX [IX_MapStoryPins_WorldId_IsActive] ON [MapStoryPins] ([WorldId], [IsActive]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123162046_addNewEntities2'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261123162046_addNewEntities2', N'9.0.11');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123173808_Phase5CustomEntitiesAndAnalytics'
)
BEGIN
    ALTER TABLE [LoreBoardNodes] DROP CONSTRAINT [CK_LoreBoardNodes_Kind];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123173808_Phase5CustomEntitiesAndAnalytics'
)
BEGIN
    CREATE TABLE [CustomEntityTypes] (
        [Id] uniqueidentifier NOT NULL,
        [WorldId] uniqueidentifier NOT NULL,
        [Name] nvarchar(100) NOT NULL,
        [SingularName] nvarchar(100) NOT NULL,
        [Icon] nvarchar(64) NOT NULL,
        [Color] nvarchar(32) NOT NULL,
        [AttributeSchemaJson] nvarchar(max) NULL,
        [SortOrder] int NOT NULL,
        [IsActive] bit NOT NULL,
        CONSTRAINT [PK_CustomEntityTypes] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_CustomEntityTypes_Worlds_WorldId] FOREIGN KEY ([WorldId]) REFERENCES [Worlds] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123173808_Phase5CustomEntitiesAndAnalytics'
)
BEGIN
    CREATE TABLE [WritingLogs] (
        [Id] uniqueidentifier NOT NULL,
        [WorldId] uniqueidentifier NOT NULL,
        [Date] date NOT NULL,
        [WordsAdded] int NOT NULL,
        [TotalWordCount] int NOT NULL,
        CONSTRAINT [PK_WritingLogs] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_WritingLogs_Worlds_WorldId] FOREIGN KEY ([WorldId]) REFERENCES [Worlds] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123173808_Phase5CustomEntitiesAndAnalytics'
)
BEGIN
    CREATE TABLE [CustomEntities] (
        [Id] uniqueidentifier NOT NULL,
        [WorldId] uniqueidentifier NOT NULL,
        [CustomEntityTypeId] uniqueidentifier NOT NULL,
        [Name] nvarchar(200) NOT NULL,
        [Subtitle] nvarchar(200) NULL,
        [Summary] nvarchar(500) NULL,
        [ContentJson] nvarchar(max) NULL,
        [AvatarUrl] nvarchar(500) NULL,
        [AttributesJson] nvarchar(max) NULL,
        [Notes] nvarchar(max) NOT NULL,
        [IsActive] bit NOT NULL,
        [Version] rowversion NOT NULL,
        CONSTRAINT [PK_CustomEntities] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_CustomEntities_CustomEntityTypes_CustomEntityTypeId] FOREIGN KEY ([CustomEntityTypeId]) REFERENCES [CustomEntityTypes] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_CustomEntities_Worlds_WorldId] FOREIGN KEY ([WorldId]) REFERENCES [Worlds] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123173808_Phase5CustomEntitiesAndAnalytics'
)
BEGIN
    EXEC(N'ALTER TABLE [LoreBoardNodes] ADD CONSTRAINT [CK_LoreBoardNodes_Kind] CHECK (([NodeKind] = 1 AND [EntityType] IS NOT NULL AND [EntityType] IN (1, 2, 3, 4, 8) AND [EntityId] IS NOT NULL) OR ([NodeKind] IN (2, 3) AND [EntityType] IS NULL AND [EntityId] IS NULL))');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123173808_Phase5CustomEntitiesAndAnalytics'
)
BEGIN
    CREATE INDEX [IX_CustomEntities_CustomEntityTypeId] ON [CustomEntities] ([CustomEntityTypeId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123173808_Phase5CustomEntitiesAndAnalytics'
)
BEGIN
    CREATE INDEX [IX_CustomEntities_WorldId_CustomEntityTypeId] ON [CustomEntities] ([WorldId], [CustomEntityTypeId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123173808_Phase5CustomEntitiesAndAnalytics'
)
BEGIN
    CREATE INDEX [IX_CustomEntities_WorldId_IsActive] ON [CustomEntities] ([WorldId], [IsActive]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123173808_Phase5CustomEntitiesAndAnalytics'
)
BEGIN
    CREATE INDEX [IX_CustomEntityTypes_WorldId_IsActive] ON [CustomEntityTypes] ([WorldId], [IsActive]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123173808_Phase5CustomEntitiesAndAnalytics'
)
BEGIN
    CREATE INDEX [IX_CustomEntityTypes_WorldId_SortOrder] ON [CustomEntityTypes] ([WorldId], [SortOrder]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123173808_Phase5CustomEntitiesAndAnalytics'
)
BEGIN
    CREATE UNIQUE INDEX [IX_WritingLogs_WorldId_Date] ON [WritingLogs] ([WorldId], [Date]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123173808_Phase5CustomEntitiesAndAnalytics'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261123173808_Phase5CustomEntitiesAndAnalytics', N'9.0.11');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123180014_Phase6AiLoreCopilot'
)
BEGIN
    CREATE TABLE [AiChatThreads] (
        [Id] uniqueidentifier NOT NULL,
        [WorldId] uniqueidentifier NOT NULL,
        [Title] nvarchar(200) NOT NULL,
        [CreatedAt] datetimeoffset NOT NULL,
        [UpdatedAt] datetimeoffset NOT NULL,
        [IsActive] bit NOT NULL,
        CONSTRAINT [PK_AiChatThreads] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_AiChatThreads_Worlds_WorldId] FOREIGN KEY ([WorldId]) REFERENCES [Worlds] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123180014_Phase6AiLoreCopilot'
)
BEGIN
    CREATE TABLE [ContinuityIssues] (
        [Id] uniqueidentifier NOT NULL,
        [WorldId] uniqueidentifier NOT NULL,
        [ChapterId] uniqueidentifier NOT NULL,
        [Severity] nvarchar(8) NOT NULL,
        [Category] nvarchar(24) NOT NULL,
        [Quote] nvarchar(500) NULL,
        [Explanation] nvarchar(1000) NOT NULL,
        [SuggestedFix] nvarchar(1000) NULL,
        [Status] nvarchar(12) NOT NULL,
        [CreatedAt] datetimeoffset NOT NULL,
        [IsActive] bit NOT NULL,
        CONSTRAINT [PK_ContinuityIssues] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_ContinuityIssues_Category] CHECK ([Category] IN ('timeline','relation','character_state','location','other')),
        CONSTRAINT [CK_ContinuityIssues_Severity] CHECK ([Severity] IN ('high','medium','low')),
        CONSTRAINT [CK_ContinuityIssues_Status] CHECK ([Status] IN ('open','resolved','dismissed')),
        CONSTRAINT [FK_ContinuityIssues_Chapters_ChapterId] FOREIGN KEY ([ChapterId]) REFERENCES [Chapters] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_ContinuityIssues_Worlds_WorldId] FOREIGN KEY ([WorldId]) REFERENCES [Worlds] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123180014_Phase6AiLoreCopilot'
)
BEGIN
    CREATE TABLE [AiChatMessages] (
        [Id] uniqueidentifier NOT NULL,
        [ThreadId] uniqueidentifier NOT NULL,
        [Role] nvarchar(16) NOT NULL,
        [Content] nvarchar(max) NOT NULL,
        [CitedEntitiesJson] nvarchar(max) NULL,
        [CreatedAt] datetimeoffset NOT NULL,
        CONSTRAINT [PK_AiChatMessages] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_AiChatMessages_Citations] CHECK ([CitedEntitiesJson] IS NULL OR ISJSON([CitedEntitiesJson]) = 1),
        CONSTRAINT [CK_AiChatMessages_Role] CHECK ([Role] IN ('user','assistant')),
        CONSTRAINT [FK_AiChatMessages_AiChatThreads_ThreadId] FOREIGN KEY ([ThreadId]) REFERENCES [AiChatThreads] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123180014_Phase6AiLoreCopilot'
)
BEGIN
    CREATE INDEX [IX_AiChatMessages_ThreadId_CreatedAt] ON [AiChatMessages] ([ThreadId], [CreatedAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123180014_Phase6AiLoreCopilot'
)
BEGIN
    CREATE INDEX [IX_AiChatThreads_WorldId] ON [AiChatThreads] ([WorldId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123180014_Phase6AiLoreCopilot'
)
BEGIN
    CREATE INDEX [IX_ContinuityIssues_ChapterId_Status] ON [ContinuityIssues] ([ChapterId], [Status]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123180014_Phase6AiLoreCopilot'
)
BEGIN
    CREATE INDEX [IX_ContinuityIssues_WorldId] ON [ContinuityIssues] ([WorldId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123180014_Phase6AiLoreCopilot'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261123180014_Phase6AiLoreCopilot', N'9.0.11');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123190018_Phase7CalendarExportsReaderPortal'
)
BEGIN
    ALTER TABLE [WorldEvents] ADD [CalendarDay] int NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123190018_Phase7CalendarExportsReaderPortal'
)
BEGIN
    ALTER TABLE [WorldEvents] ADD [CalendarEraId] uniqueidentifier NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123190018_Phase7CalendarExportsReaderPortal'
)
BEGIN
    ALTER TABLE [WorldEvents] ADD [CalendarMonth] int NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123190018_Phase7CalendarExportsReaderPortal'
)
BEGIN
    ALTER TABLE [WorldEvents] ADD [CalendarYear] int NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123190018_Phase7CalendarExportsReaderPortal'
)
BEGIN
    CREATE TABLE [WorldCalendars] (
        [Id] uniqueidentifier NOT NULL,
        [WorldId] uniqueidentifier NOT NULL,
        [Name] nvarchar(150) NOT NULL,
        [ErasJson] nvarchar(max) NOT NULL,
        [MonthsJson] nvarchar(max) NOT NULL,
        [DaysPerWeek] int NOT NULL,
        [WeekdaysJson] nvarchar(max) NULL,
        [IsActive] bit NOT NULL,
        CONSTRAINT [PK_WorldCalendars] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_WorldCalendars_Json] CHECK (ISJSON([ErasJson]) = 1 AND ISJSON([MonthsJson]) = 1 AND ([WeekdaysJson] IS NULL OR ISJSON([WeekdaysJson]) = 1) AND [DaysPerWeek] > 0),
        CONSTRAINT [FK_WorldCalendars_Worlds_WorldId] FOREIGN KEY ([WorldId]) REFERENCES [Worlds] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123190018_Phase7CalendarExportsReaderPortal'
)
BEGIN
    CREATE TABLE [WorldShareLinks] (
        [Id] uniqueidentifier NOT NULL,
        [WorldId] uniqueidentifier NOT NULL,
        [Slug] nvarchar(100) NOT NULL,
        [Title] nvarchar(200) NOT NULL,
        [AccessMode] nvarchar(16) NOT NULL,
        [PasswordHash] nvarchar(256) NULL,
        [MaxStoryId] uniqueidentifier NULL,
        [MaxChapterOrder] int NULL,
        [MaxTimelineSortOrder] float NULL,
        [AllowedSectionsJson] nvarchar(max) NOT NULL,
        [IsActive] bit NOT NULL,
        [CreatedAt] datetimeoffset NOT NULL,
        CONSTRAINT [PK_WorldShareLinks] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_WorldShareLinks_Access] CHECK (([AccessMode] = 'public' AND [PasswordHash] IS NULL) OR ([AccessMode] = 'password' AND [PasswordHash] IS NOT NULL)),
        CONSTRAINT [CK_WorldShareLinks_Cutoff] CHECK ([MaxChapterOrder] IS NULL OR ([MaxStoryId] IS NOT NULL AND [MaxChapterOrder] >= 0)),
        CONSTRAINT [CK_WorldShareLinks_Sections] CHECK (ISJSON([AllowedSectionsJson]) = 1),
        CONSTRAINT [FK_WorldShareLinks_Stories_MaxStoryId] FOREIGN KEY ([MaxStoryId]) REFERENCES [Stories] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_WorldShareLinks_Worlds_WorldId] FOREIGN KEY ([WorldId]) REFERENCES [Worlds] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123190018_Phase7CalendarExportsReaderPortal'
)
BEGIN
    EXEC(N'ALTER TABLE [WorldEvents] ADD CONSTRAINT [CK_WorldEvents_CalendarDate] CHECK (([CalendarEraId] IS NULL AND [CalendarYear] IS NULL AND [CalendarMonth] IS NULL AND [CalendarDay] IS NULL) OR ([CalendarEraId] IS NOT NULL AND [CalendarYear] IS NOT NULL AND [CalendarMonth] IS NOT NULL AND [CalendarDay] IS NOT NULL AND [CalendarYear] > 0 AND [CalendarMonth] > 0 AND [CalendarDay] > 0))');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123190018_Phase7CalendarExportsReaderPortal'
)
BEGIN
    CREATE UNIQUE INDEX [IX_WorldCalendars_WorldId] ON [WorldCalendars] ([WorldId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123190018_Phase7CalendarExportsReaderPortal'
)
BEGIN
    CREATE INDEX [IX_WorldShareLinks_MaxStoryId] ON [WorldShareLinks] ([MaxStoryId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123190018_Phase7CalendarExportsReaderPortal'
)
BEGIN
    CREATE UNIQUE INDEX [IX_WorldShareLinks_Slug] ON [WorldShareLinks] ([Slug]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123190018_Phase7CalendarExportsReaderPortal'
)
BEGIN
    CREATE INDEX [IX_WorldShareLinks_WorldId_IsActive] ON [WorldShareLinks] ([WorldId], [IsActive]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123190018_Phase7CalendarExportsReaderPortal'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261123190018_Phase7CalendarExportsReaderPortal', N'9.0.11');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123192626_Phase25ProLoreBoardCanvas'
)
BEGIN
    ALTER TABLE [LoreBoardNodes] DROP CONSTRAINT [CK_LoreBoardNodes_Kind];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123192626_Phase25ProLoreBoardCanvas'
)
BEGIN
    ALTER TABLE [LoreBoards] ADD [BookmarksJson] nvarchar(max) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123192626_Phase25ProLoreBoardCanvas'
)
BEGIN
    ALTER TABLE [LoreBoards] ADD [TemplateType] nvarchar(32) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123192626_Phase25ProLoreBoardCanvas'
)
BEGIN
    ALTER TABLE [LoreBoardNodes] ADD [BoundEntityId] uniqueidentifier NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123192626_Phase25ProLoreBoardCanvas'
)
BEGIN
    ALTER TABLE [LoreBoardNodes] ADD [BoundEntityType] int NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123192626_Phase25ProLoreBoardCanvas'
)
BEGIN
    ALTER TABLE [LoreBoardNodes] ADD [ConfigJson] nvarchar(max) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123192626_Phase25ProLoreBoardCanvas'
)
BEGIN
    ALTER TABLE [LoreBoardNodes] ADD [DisplayMode] nvarchar(16) NOT NULL DEFAULT N'standard';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123192626_Phase25ProLoreBoardCanvas'
)
BEGIN
    ALTER TABLE [LoreBoardNodes] ADD [MediaUrl] nvarchar(500) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123192626_Phase25ProLoreBoardCanvas'
)
BEGIN
    ALTER TABLE [LoreBoardNodes] ADD [ParentFrameId] uniqueidentifier NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123192626_Phase25ProLoreBoardCanvas'
)
BEGIN
    ALTER TABLE [LoreBoardNodes] ADD [TargetBoardId] uniqueidentifier NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123192626_Phase25ProLoreBoardCanvas'
)
BEGIN
    ALTER TABLE [EntityRelations] ADD [Color] nvarchar(32) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123192626_Phase25ProLoreBoardCanvas'
)
BEGIN
    ALTER TABLE [EntityRelations] ADD [EndSortOrder] float NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123192626_Phase25ProLoreBoardCanvas'
)
BEGIN
    ALTER TABLE [EntityRelations] ADD [StartSortOrder] float NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123192626_Phase25ProLoreBoardCanvas'
)
BEGIN
    ALTER TABLE [EntityRelations] ADD [StylePreset] nvarchar(32) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123192626_Phase25ProLoreBoardCanvas'
)
BEGIN
    CREATE TABLE [LoreBoardEdges] (
        [Id] uniqueidentifier NOT NULL,
        [BoardId] uniqueidentifier NOT NULL,
        [SourceNodeId] uniqueidentifier NOT NULL,
        [TargetNodeId] uniqueidentifier NOT NULL,
        [Label] nvarchar(200) NULL,
        [Color] nvarchar(32) NULL,
        [StrokeStyle] nvarchar(16) NOT NULL DEFAULT N'dashed',
        [IsBidirectional] bit NOT NULL,
        [IsActive] bit NOT NULL,
        CONSTRAINT [PK_LoreBoardEdges] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_LoreBoardEdges_Stroke] CHECK ([StrokeStyle] IN (N'dashed', N'dotted', N'solid')),
        CONSTRAINT [FK_LoreBoardEdges_LoreBoardNodes_SourceNodeId] FOREIGN KEY ([SourceNodeId]) REFERENCES [LoreBoardNodes] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_LoreBoardEdges_LoreBoardNodes_TargetNodeId] FOREIGN KEY ([TargetNodeId]) REFERENCES [LoreBoardNodes] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_LoreBoardEdges_LoreBoards_BoardId] FOREIGN KEY ([BoardId]) REFERENCES [LoreBoards] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123192626_Phase25ProLoreBoardCanvas'
)
BEGIN
    EXEC(N'ALTER TABLE [LoreBoards] ADD CONSTRAINT [CK_LoreBoards_Bookmarks] CHECK ([BookmarksJson] IS NULL OR ISJSON([BookmarksJson]) = 1)');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123192626_Phase25ProLoreBoardCanvas'
)
BEGIN
    CREATE INDEX [IX_LoreBoardNodes_ParentFrameId] ON [LoreBoardNodes] ([ParentFrameId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123192626_Phase25ProLoreBoardCanvas'
)
BEGIN
    CREATE INDEX [IX_LoreBoardNodes_TargetBoardId] ON [LoreBoardNodes] ([TargetBoardId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123192626_Phase25ProLoreBoardCanvas'
)
BEGIN
    EXEC(N'ALTER TABLE [LoreBoardNodes] ADD CONSTRAINT [CK_LoreBoardNodes_Config] CHECK ([ConfigJson] IS NULL OR ISJSON([ConfigJson]) = 1)');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123192626_Phase25ProLoreBoardCanvas'
)
BEGIN
    EXEC(N'ALTER TABLE [LoreBoardNodes] ADD CONSTRAINT [CK_LoreBoardNodes_DisplayMode] CHECK ([DisplayMode] IN (N''compact'', N''standard'', N''expanded''))');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123192626_Phase25ProLoreBoardCanvas'
)
BEGIN
    EXEC(N'ALTER TABLE [LoreBoardNodes] ADD CONSTRAINT [CK_LoreBoardNodes_Kind] CHECK (([NodeKind] = 1 AND [EntityType] IS NOT NULL AND [EntityType] IN (1, 2, 3, 4, 5, 6, 8) AND [EntityId] IS NOT NULL AND [TargetBoardId] IS NULL AND [MediaUrl] IS NULL) OR ([NodeKind] = 2 AND [EntityType] IS NULL AND [EntityId] IS NULL AND [TargetBoardId] IS NULL AND [BoundEntityType] IS NULL AND [BoundEntityId] IS NULL AND [MediaUrl] IS NULL) OR ([NodeKind] = 3 AND [EntityType] IS NULL AND [EntityId] IS NULL AND [TargetBoardId] IS NULL AND [MediaUrl] IS NULL AND (([BoundEntityType] IS NULL AND [BoundEntityId] IS NULL) OR ([BoundEntityType] IN (1, 3) AND [BoundEntityId] IS NOT NULL))) OR ([NodeKind] = 4 AND [EntityType] IS NULL AND [EntityId] IS NULL AND [TargetBoardId] IS NOT NULL AND [BoundEntityType] IS NULL AND [BoundEntityId] IS NULL AND [MediaUrl] IS NULL) OR ([NodeKind] = 5 AND [EntityType] IS NULL AND [EntityId] IS NULL AND [TargetBoardId] IS NULL AND [BoundEntityType] IS NULL AND [BoundEntityId] IS NULL AND [MediaUrl] IS NOT NULL) OR ([NodeKind] = 6 AND [EntityType] IS NULL AND [EntityId] IS NULL AND [TargetBoardId] IS NULL AND [BoundEntityType] IS NULL AND [BoundEntityId] IS NULL AND [MediaUrl] IS NULL AND [ConfigJson] IS NOT NULL AND ISJSON([ConfigJson]) = 1))');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123192626_Phase25ProLoreBoardCanvas'
)
BEGIN
    CREATE INDEX [IX_LoreBoardEdges_BoardId_IsActive] ON [LoreBoardEdges] ([BoardId], [IsActive]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123192626_Phase25ProLoreBoardCanvas'
)
BEGIN
    CREATE INDEX [IX_LoreBoardEdges_SourceNodeId] ON [LoreBoardEdges] ([SourceNodeId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123192626_Phase25ProLoreBoardCanvas'
)
BEGIN
    CREATE INDEX [IX_LoreBoardEdges_TargetNodeId] ON [LoreBoardEdges] ([TargetNodeId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123192626_Phase25ProLoreBoardCanvas'
)
BEGIN
    ALTER TABLE [LoreBoardNodes] ADD CONSTRAINT [FK_LoreBoardNodes_LoreBoardNodes_ParentFrameId] FOREIGN KEY ([ParentFrameId]) REFERENCES [LoreBoardNodes] ([Id]) ON DELETE NO ACTION;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123192626_Phase25ProLoreBoardCanvas'
)
BEGIN
    ALTER TABLE [LoreBoardNodes] ADD CONSTRAINT [FK_LoreBoardNodes_LoreBoards_TargetBoardId] FOREIGN KEY ([TargetBoardId]) REFERENCES [LoreBoards] ([Id]) ON DELETE NO ACTION;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261123192626_Phase25ProLoreBoardCanvas'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261123192626_Phase25ProLoreBoardCanvas', N'9.0.11');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261124134910_CharacterArc'
)
BEGIN
    ALTER TABLE [Characters] ADD [ArcJson] nvarchar(max) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261124134910_CharacterArc'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261124134910_CharacterArc', N'9.0.11');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126131743_ChapterAiSummary'
)
BEGIN
    CREATE TABLE [ChapterSummaries] (
        [Id] uniqueidentifier NOT NULL,
        [ChapterId] uniqueidentifier NOT NULL,
        [WorldId] uniqueidentifier NOT NULL,
        [Logline] nvarchar(500) NOT NULL,
        [KeyBeatsJson] nvarchar(max) NOT NULL,
        [CharacterArcsJson] nvarchar(max) NOT NULL,
        [OpenThreadsJson] nvarchar(max) NOT NULL,
        [ToneAndPacing] nvarchar(300) NULL,
        [SourceWordCount] int NOT NULL,
        [SourceContentHash] nvarchar(64) NOT NULL,
        [GeneratedAtUtc] datetime2 NOT NULL,
        [UpdatedAtUtc] datetime2 NOT NULL,
        [IsActive] bit NOT NULL,
        [Version] rowversion NOT NULL,
        CONSTRAINT [PK_ChapterSummaries] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_ChapterSummaries_Chapters_ChapterId] FOREIGN KEY ([ChapterId]) REFERENCES [Chapters] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_ChapterSummaries_Worlds_WorldId] FOREIGN KEY ([WorldId]) REFERENCES [Worlds] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126131743_ChapterAiSummary'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_ChapterSummaries_ChapterId] ON [ChapterSummaries] ([ChapterId]) WHERE [IsActive] = 1');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126131743_ChapterAiSummary'
)
BEGIN
    CREATE INDEX [IX_ChapterSummaries_WorldId_IsActive] ON [ChapterSummaries] ([WorldId], [IsActive]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126131743_ChapterAiSummary'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261126131743_ChapterAiSummary', N'9.0.11');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126135207_StoryMusic'
)
BEGIN
    CREATE TABLE [WorldMusicTracks] (
        [Id] uniqueidentifier NOT NULL,
        [WorldId] uniqueidentifier NOT NULL,
        [Title] nvarchar(200) NOT NULL,
        [Artist] nvarchar(200) NULL,
        [FileUrl] nvarchar(500) NOT NULL,
        [ContentType] nvarchar(100) NOT NULL,
        [StoredFile] nvarchar(80) NOT NULL,
        [DurationSeconds] int NULL,
        [FileSizeBytes] bigint NOT NULL,
        [CreatedAtUtc] datetime2 NOT NULL,
        [IsActive] bit NOT NULL,
        [Version] rowversion NOT NULL,
        CONSTRAINT [PK_WorldMusicTracks] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_WorldMusicTracks_Size] CHECK ([FileSizeBytes] > 0),
        CONSTRAINT [FK_WorldMusicTracks_Worlds_WorldId] FOREIGN KEY ([WorldId]) REFERENCES [Worlds] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126135207_StoryMusic'
)
BEGIN
    CREATE TABLE [StoryMusicTracks] (
        [StoryId] uniqueidentifier NOT NULL,
        [TrackId] uniqueidentifier NOT NULL,
        [OrderIndex] int NOT NULL,
        CONSTRAINT [PK_StoryMusicTracks] PRIMARY KEY ([StoryId], [TrackId]),
        CONSTRAINT [FK_StoryMusicTracks_Stories_StoryId] FOREIGN KEY ([StoryId]) REFERENCES [Stories] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_StoryMusicTracks_WorldMusicTracks_TrackId] FOREIGN KEY ([TrackId]) REFERENCES [WorldMusicTracks] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126135207_StoryMusic'
)
BEGIN
    CREATE INDEX [IX_StoryMusicTracks_StoryId_OrderIndex] ON [StoryMusicTracks] ([StoryId], [OrderIndex]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126135207_StoryMusic'
)
BEGIN
    CREATE INDEX [IX_StoryMusicTracks_TrackId] ON [StoryMusicTracks] ([TrackId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126135207_StoryMusic'
)
BEGIN
    CREATE INDEX [IX_WorldMusicTracks_WorldId_IsActive] ON [WorldMusicTracks] ([WorldId], [IsActive]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126135207_StoryMusic'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261126135207_StoryMusic', N'9.0.11');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126145527_ChapterImages'
)
BEGIN
    CREATE TABLE [ChapterImages] (
        [Id] uniqueidentifier NOT NULL,
        [ChapterId] uniqueidentifier NOT NULL,
        [WorldId] uniqueidentifier NOT NULL,
        [ImageUrl] nvarchar(500) NOT NULL,
        [StoredFile] nvarchar(64) NOT NULL,
        [PromptUsed] nvarchar(4000) NOT NULL,
        [Style] nvarchar(64) NOT NULL,
        [AspectRatio] nvarchar(16) NOT NULL,
        [IsCover] bit NOT NULL,
        [IsActive] bit NOT NULL,
        [CreatedAtUtc] datetime2 NOT NULL,
        CONSTRAINT [PK_ChapterImages] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_ChapterImages_Aspect] CHECK ([AspectRatio] IN ('16:9','3:4','1:1')),
        CONSTRAINT [FK_ChapterImages_Chapters_ChapterId] FOREIGN KEY ([ChapterId]) REFERENCES [Chapters] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_ChapterImages_Worlds_WorldId] FOREIGN KEY ([WorldId]) REFERENCES [Worlds] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126145527_ChapterImages'
)
BEGIN
    CREATE INDEX [IX_ChapterImages_ChapterId_IsActive] ON [ChapterImages] ([ChapterId], [IsActive]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126145527_ChapterImages'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_ChapterImages_ChapterId_IsCover] ON [ChapterImages] ([ChapterId], [IsCover]) WHERE [IsActive] = 1 AND [IsCover] = 1');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126145527_ChapterImages'
)
BEGIN
    CREATE INDEX [IX_ChapterImages_WorldId] ON [ChapterImages] ([WorldId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126145527_ChapterImages'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261126145527_ChapterImages', N'9.0.11');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126153406_ChapterCharacterArc'
)
BEGIN
    CREATE TABLE [ChapterCharacterArcs] (
        [Id] uniqueidentifier NOT NULL,
        [WorldId] uniqueidentifier NOT NULL,
        [StoryId] uniqueidentifier NOT NULL,
        [ChapterId] uniqueidentifier NOT NULL,
        [CharacterId] uniqueidentifier NOT NULL,
        [Role] nvarchar(20) NOT NULL,
        [EmotionalState] nvarchar(120) NULL,
        [ArcNote] nvarchar(500) NULL,
        [Source] nvarchar(20) NOT NULL,
        [UpdatedAtUtc] datetime2 NOT NULL,
        [IsActive] bit NOT NULL,
        [Version] rowversion NOT NULL,
        CONSTRAINT [PK_ChapterCharacterArcs] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_ChapterCharacterArcs_Role] CHECK ([Role] IN ('pov','present','mentioned')),
        CONSTRAINT [CK_ChapterCharacterArcs_Source] CHECK ([Source] IN ('auto','ai','manual')),
        CONSTRAINT [FK_ChapterCharacterArcs_Chapters_ChapterId] FOREIGN KEY ([ChapterId]) REFERENCES [Chapters] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_ChapterCharacterArcs_Characters_CharacterId] FOREIGN KEY ([CharacterId]) REFERENCES [Characters] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_ChapterCharacterArcs_Stories_StoryId] FOREIGN KEY ([StoryId]) REFERENCES [Stories] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_ChapterCharacterArcs_Worlds_WorldId] FOREIGN KEY ([WorldId]) REFERENCES [Worlds] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126153406_ChapterCharacterArc'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_ChapterCharacterArcs_ChapterId_CharacterId] ON [ChapterCharacterArcs] ([ChapterId], [CharacterId]) WHERE [IsActive] = 1');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126153406_ChapterCharacterArc'
)
BEGIN
    CREATE INDEX [IX_ChapterCharacterArcs_ChapterId_IsActive] ON [ChapterCharacterArcs] ([ChapterId], [IsActive]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126153406_ChapterCharacterArc'
)
BEGIN
    CREATE INDEX [IX_ChapterCharacterArcs_CharacterId] ON [ChapterCharacterArcs] ([CharacterId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126153406_ChapterCharacterArc'
)
BEGIN
    CREATE INDEX [IX_ChapterCharacterArcs_StoryId_CharacterId_IsActive] ON [ChapterCharacterArcs] ([StoryId], [CharacterId], [IsActive]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126153406_ChapterCharacterArc'
)
BEGIN
    CREATE INDEX [IX_ChapterCharacterArcs_WorldId_IsActive] ON [ChapterCharacterArcs] ([WorldId], [IsActive]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126153406_ChapterCharacterArc'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261126153406_ChapterCharacterArc', N'9.0.11');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126162853_WritingSprintSessions'
)
BEGIN
    ALTER TABLE [WritingLogs] ADD [FocusMinutes] int NOT NULL DEFAULT 0;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126162853_WritingSprintSessions'
)
BEGIN
    ALTER TABLE [WritingLogs] ADD [SprintsCompleted] int NOT NULL DEFAULT 0;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126162853_WritingSprintSessions'
)
BEGIN
    CREATE TABLE [WritingSprintSessions] (
        [Id] uniqueidentifier NOT NULL,
        [WorldId] uniqueidentifier NOT NULL,
        [StoryId] uniqueidentifier NULL,
        [ChapterId] uniqueidentifier NULL,
        [StartedAtUtc] datetime2 NOT NULL,
        [EndedAtUtc] datetime2 NOT NULL,
        [FocusMinutes] int NOT NULL,
        [TargetMinutes] int NOT NULL,
        [WordsWritten] int NOT NULL,
        [Completed] bit NOT NULL,
        [IsActive] bit NOT NULL,
        CONSTRAINT [PK_WritingSprintSessions] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_WritingSprintSessions_Minutes] CHECK ([FocusMinutes] >= 0 AND [TargetMinutes] > 0 AND [WordsWritten] >= 0),
        CONSTRAINT [FK_WritingSprintSessions_Chapters_ChapterId] FOREIGN KEY ([ChapterId]) REFERENCES [Chapters] ([Id]) ON DELETE SET NULL,
        CONSTRAINT [FK_WritingSprintSessions_Stories_StoryId] FOREIGN KEY ([StoryId]) REFERENCES [Stories] ([Id]) ON DELETE SET NULL,
        CONSTRAINT [FK_WritingSprintSessions_Worlds_WorldId] FOREIGN KEY ([WorldId]) REFERENCES [Worlds] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126162853_WritingSprintSessions'
)
BEGIN
    CREATE INDEX [IX_WritingSprintSessions_ChapterId] ON [WritingSprintSessions] ([ChapterId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126162853_WritingSprintSessions'
)
BEGIN
    CREATE INDEX [IX_WritingSprintSessions_StoryId] ON [WritingSprintSessions] ([StoryId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126162853_WritingSprintSessions'
)
BEGIN
    CREATE INDEX [IX_WritingSprintSessions_WorldId_IsActive] ON [WritingSprintSessions] ([WorldId], [IsActive]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126162853_WritingSprintSessions'
)
BEGIN
    CREATE INDEX [IX_WritingSprintSessions_WorldId_StartedAtUtc] ON [WritingSprintSessions] ([WorldId], [StartedAtUtc]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126162853_WritingSprintSessions'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261126162853_WritingSprintSessions', N'9.0.11');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126230247_CharacterDepth'
)
BEGIN
    ALTER TABLE [Characters] ADD [HiddenTruth] nvarchar(2000) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126230247_CharacterDepth'
)
BEGIN
    ALTER TABLE [Characters] ADD [IsArchived] bit NOT NULL DEFAULT CAST(0 AS bit);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126230247_CharacterDepth'
)
BEGIN
    ALTER TABLE [Characters] ADD [PublicMask] nvarchar(2000) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126230247_CharacterDepth'
)
BEGIN
    ALTER TABLE [Characters] ADD [Status] nvarchar(20) NOT NULL DEFAULT N'Alive';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126230247_CharacterDepth'
)
BEGIN
    ALTER TABLE [Characters] ADD [Tier] nvarchar(20) NOT NULL DEFAULT N'Supporting';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126230247_CharacterDepth'
)
BEGIN
    ALTER TABLE [Characters] ADD [TraitsJson] nvarchar(max) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126230247_CharacterDepth'
)
BEGIN
    ALTER TABLE [Characters] ADD [VoiceJson] nvarchar(max) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126230247_CharacterDepth'
)
BEGIN
    CREATE INDEX [IX_Characters_WorldId_IsArchived] ON [Characters] ([WorldId], [IsArchived]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126230247_CharacterDepth'
)
BEGIN
    EXEC(N'ALTER TABLE [Characters] ADD CONSTRAINT [CK_Characters_Status] CHECK ([Status] IN (''Alive'',''Deceased'',''Missing'',''Unknown'',''Retired''))');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126230247_CharacterDepth'
)
BEGIN
    EXEC(N'ALTER TABLE [Characters] ADD CONSTRAINT [CK_Characters_Tier] CHECK ([Tier] IN (''Main'',''Supporting'',''Minor'',''Historical''))');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126230247_CharacterDepth'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261126230247_CharacterDepth', N'9.0.11');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126232400_CharacterContinuityNote'
)
BEGIN
    ALTER TABLE [Characters] ADD [ContinuityNote] nvarchar(2000) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126232400_CharacterContinuityNote'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261126232400_CharacterContinuityNote', N'9.0.11');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126234046_Phase3AvatarStudio'
)
BEGIN
    ALTER TABLE [Worlds] ADD [DefaultArtStyle] nvarchar(64) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126234046_Phase3AvatarStudio'
)
BEGIN
    CREATE TABLE [CharacterAvatars] (
        [Id] uniqueidentifier NOT NULL,
        [WorldId] uniqueidentifier NOT NULL,
        [CharacterId] uniqueidentifier NOT NULL,
        [StoredFile] nvarchar(64) NOT NULL,
        [Prompt] nvarchar(2000) NULL,
        [Style] nvarchar(64) NULL,
        [Label] nvarchar(80) NULL,
        [Source] nvarchar(16) NOT NULL,
        [CreatedAt] datetimeoffset NOT NULL,
        CONSTRAINT [PK_CharacterAvatars] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_CharacterAvatars_Source] CHECK ([Source] IN ('generated','uploaded','cropped')),
        CONSTRAINT [FK_CharacterAvatars_Characters_CharacterId] FOREIGN KEY ([CharacterId]) REFERENCES [Characters] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_CharacterAvatars_Worlds_WorldId] FOREIGN KEY ([WorldId]) REFERENCES [Worlds] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126234046_Phase3AvatarStudio'
)
BEGIN
    CREATE INDEX [IX_CharacterAvatars_CharacterId_CreatedAt] ON [CharacterAvatars] ([CharacterId], [CreatedAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126234046_Phase3AvatarStudio'
)
BEGIN
    CREATE INDEX [IX_CharacterAvatars_WorldId_CreatedAt] ON [CharacterAvatars] ([WorldId], [CreatedAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126234046_Phase3AvatarStudio'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261126234046_Phase3AvatarStudio', N'9.0.11');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127222958_WorldArchive'
)
BEGIN
    ALTER TABLE [Worlds] ADD [IsArchived] bit NOT NULL DEFAULT CAST(0 AS bit);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127222958_WorldArchive'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261127222958_WorldArchive', N'9.0.11');
END;

COMMIT;
GO


