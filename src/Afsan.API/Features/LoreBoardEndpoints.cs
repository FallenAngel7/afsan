using System.Security.Claims;
using System.Text.Json;
using Afsan.Application.Lore;
using Afsan.Domain.Entities;
using Afsan.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using static Afsan.API.Features.WorldEndpoints;

namespace Afsan.API.Features;

public static class LoreBoardEndpoints
{
    public sealed record BoardWrite(string? Title, string? Description);
    public sealed record TemplateWrite(string TemplateType, string? Title);
    public sealed record NodeCreate(LoreBoardNodeKind NodeKind, WorldEntityType? EntityType, Guid? EntityId,
        double X, double Y, double? Width, double? Height, string? Color, string? Text,
        string? DisplayMode = null, Guid? ParentFrameId = null, WorldEntityType? BoundEntityType = null,
        Guid? BoundEntityId = null, Guid? TargetBoardId = null, string? MediaUrl = null, string? ConfigJson = null);
    public sealed record NodeWrite(string? Color, string? Text, double? X, double? Y, double? Width, double? Height,
        string? DisplayMode = null, Guid? ParentFrameId = null, WorldEntityType? BoundEntityType = null,
        Guid? BoundEntityId = null, Guid? TargetBoardId = null, string? MediaUrl = null, string? ConfigJson = null);
    public sealed record NodePosition(Guid Id, double X, double Y, double? Width, double? Height);
    public sealed record Viewport(double X, double Y, double Zoom);
    public sealed record LayoutWrite(NodePosition?[]? Nodes, Viewport? ViewportJson);
    public sealed record ScratchpadWrite(Guid SourceNodeId, Guid TargetNodeId, string? Label, string? Color,
        string? StrokeStyle, bool IsBidirectional);
    public sealed record ScratchpadUpdate(string? Label, string? Color, string? StrokeStyle, bool? IsBidirectional);
    public sealed record BookmarkItem(string Id, string Title, double X, double Y, double Zoom);
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private static readonly HashSet<string> DisplayModes = ["compact", "standard", "expanded"];
    private static readonly HashSet<string> StrokeStyles = ["dashed", "dotted", "solid"];
    private static readonly HashSet<string> Templates =
        ["family_tree", "faction_web", "mystery_board", "three_act_plot"];
    private static readonly HashSet<string> StylePresets =
        ["bloodline", "ally", "rival", "secret", "hierarchy"];

    public static void MapLoreBoards(this WebApplication app)
    {
        var boards = app.MapGroup("/api/worlds/{worldId:guid}/boards").RequireAuthorization();
        boards.MapGet("", List);
        boards.MapPost("", Create);
        boards.MapPost("/from-template", FromTemplate);
        var board = boards.MapGroup("/{boardId:guid}");
        board.MapGet("", Get);
        board.MapPut("", Update);
        board.MapDelete("", Deactivate);
        board.MapPut("/layout", SaveLayout);
        board.MapPut("/bookmarks", SaveBookmarks);
        board.MapPost("/media", UploadMedia);
        board.MapGet("/media/{fileName}", GetMedia);
        board.MapPost("/nodes", CreateNode);
        board.MapPut("/nodes/{nodeId:guid}", UpdateNode);
        board.MapDelete("/nodes/{nodeId:guid}", DeactivateNode);
        board.MapPost("/expand-node/{nodeId:guid}", ExpandNode);
        board.MapPost("/scratchpad-edges", CreateScratchpad);
        board.MapPut("/scratchpad-edges/{edgeId:guid}", UpdateScratchpad);
        board.MapDelete("/scratchpad-edges/{edgeId:guid}", DeactivateScratchpad);
    }

    private static IQueryable<LoreBoard> Boards(AfsanDbContext db, Guid worldId) =>
        db.LoreBoards.Where(board => board.WorldId == worldId && board.IsActive);

    private static IQueryable<LoreBoard> OwnedBoard(AfsanDbContext db, ClaimsPrincipal user, Guid worldId, Guid boardId) =>
        Boards(db, worldId).Where(board => board.Id == boardId &&
            OwnedWorlds(db, user.UserId()).Any(world => world.Id == board.WorldId));

    private static IQueryable<LoreBoardNode> Nodes(AfsanDbContext db, Guid boardId) =>
        db.LoreBoardNodes.Where(node => node.BoardId == boardId && node.IsActive);

    private static IQueryable<LoreBoardEdge> Edges(AfsanDbContext db, Guid boardId) =>
        db.LoreBoardEdges.Where(edge => edge.BoardId == boardId && edge.IsActive);

    private static object Metadata(LoreBoard board) => new
    {
        board.Id, board.WorldId, board.Title, board.Description, board.IsDefault, board.TemplateType
    };

    private static object Card(LoreBoardNode node, object? entity = null, object? portal = null, object? mapSnippet = null) => new
    {
        node.Id, node.NodeKind, node.EntityType, node.EntityId, node.X, node.Y, node.Width, node.Height, node.Color, node.Text,
        displayMode = node.DisplayMode, parentFrameId = node.ParentFrameId, boundEntityType = node.BoundEntityType,
        boundEntityId = node.BoundEntityId, targetBoardId = node.TargetBoardId, mediaUrl = node.MediaUrl,
        configJson = ConnectedLore.ReadJson(node.ConfigJson), entity, portal, mapSnippet
    };

    private static object EntityCard(ConnectedLore.Entry entry, object? extras = null) => new
    {
        entry.Id, entry.Type, entry.Name, entry.Subtitle, entry.AvatarUrl, entry.Summary,
        entry.ParentId, entry.CustomTypeName, entry.Icon, extras
    };

    private static object ScratchpadCard(LoreBoardEdge edge) => new
    {
        edge.Id, edge.BoardId, edge.SourceNodeId, edge.TargetNodeId, edge.Label, edge.Color,
        edge.StrokeStyle, edge.IsBidirectional
    };

    private static EntityKey Key(LoreBoardNode node) => new(node.EntityType!.Value, node.EntityId!.Value);

    private static bool Pinable(WorldEntityType type) => type is WorldEntityType.Place or WorldEntityType.Character
        or WorldEntityType.Group or WorldEntityType.Map or WorldEntityType.Event or WorldEntityType.Chapter
        or WorldEntityType.CustomEntity;

    private static async Task<IResult> List(Guid worldId, ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct)
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        var active = Boards(db, worldId);
        var boards = await active.AsNoTracking().OrderByDescending(board => board.IsDefault)
            .ThenBy(board => board.Title).ThenBy(board => board.Id).ToListAsync(ct);
        if (boards.Count > 0) return Results.Ok(boards.Select(Metadata));
        return await InTransaction(db, async () =>
        {
            boards = await active.OrderByDescending(board => board.IsDefault).ThenBy(board => board.Title)
                .ThenBy(board => board.Id).ToListAsync(ct);
            if (boards.Count == 0)
            {
                var board = new LoreBoard { Id = Guid.NewGuid(), WorldId = worldId, Title = "نقشه روابط اصلی", IsDefault = true };
                db.LoreBoards.Add(board);
                await db.SaveChangesAsync(ct);
                boards.Add(board);
            }
            return Results.Ok(boards.Select(Metadata));
        }, ct);
    }

    private static Task<IResult> Create(Guid worldId, BoardWrite input, ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct) =>
        InTransaction(db, async () =>
        {
            if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
            if (!ValidBoard(input)) return Invalid("عنوان یا توضیحات تخته نامعتبر است.");
            var board = new LoreBoard
            {
                Id = Guid.NewGuid(), WorldId = worldId, Title = input.Title!.Trim(), Description = input.Description?.Trim(),
                IsDefault = !await Boards(db, worldId).AnyAsync(ct)
            };
            db.LoreBoards.Add(board);
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/worlds/{worldId}/boards/{board.Id}", Metadata(board));
        }, ct);

    private static Task<IResult> FromTemplate(Guid worldId, TemplateWrite input, ClaimsPrincipal user, AfsanDbContext db,
        CancellationToken ct) => InTransaction(db, async () =>
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        var template = input.TemplateType?.Trim();
        if (template is null || !Templates.Contains(template)) return Invalid("قالب تخته نامعتبر است.");
        var title = string.IsNullOrWhiteSpace(input.Title) ? TemplateTitle(template) : input.Title.Trim();
        if (title.Length is 0 or > 200) return Invalid("عنوان تخته نامعتبر است.");
        var board = new LoreBoard
        {
            Id = Guid.NewGuid(), WorldId = worldId, Title = title, TemplateType = template,
            IsDefault = !await Boards(db, worldId).AnyAsync(ct)
        };
        db.LoreBoards.Add(board);
        foreach (var seed in TemplateSeeds(template, board.Id)) db.LoreBoardNodes.Add(seed);
        await db.SaveChangesAsync(ct);
        return Results.Created($"/api/worlds/{worldId}/boards/{board.Id}", Metadata(board));
    }, ct);

    private static async Task<IResult> Get(Guid worldId, Guid boardId, ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct)
    {
        var board = await OwnedBoard(db, user, worldId, boardId).AsNoTracking().SingleOrDefaultAsync(ct);
        if (board is null) return Results.NotFound();
        var active = Nodes(db, boardId);
        var nodes = await active.AsNoTracking().OrderBy(node => node.NodeKind).ThenBy(node => node.Id).ToListAsync(ct);
        var entries = await ConnectedLore.Resolve(db, worldId, nodes.Where(node => node.NodeKind == LoreBoardNodeKind.Entity).Select(Key), ct);
        var eventExtras = await EventExtras(db, worldId, nodes, ct);
        var chapterExtras = await ChapterExtras(db, worldId, nodes, ct);
        var portals = await PortalMeta(db, worldId, nodes, ct);
        var maps = await MapSnippetMeta(db, worldId, nodes, ct);
        var relations = await db.EntityRelations.AsNoTracking().Where(relation => relation.WorldId == worldId && relation.IsActive &&
                active.Any(node => node.EntityType == relation.SourceType && node.EntityId == relation.SourceId) &&
                active.Any(node => node.EntityType == relation.TargetType && node.EntityId == relation.TargetId))
            .OrderBy(relation => relation.Id).ToListAsync(ct);
        var edges = relations.Select(relation => new
        {
            relation.Id, relation.Label, relation.RelationType, relation.IsBidirectional, relation.Notes,
            relation.StylePreset, relation.Color, relation.StartSortOrder, relation.EndSortOrder,
            source = entries.GetValueOrDefault(new(relation.SourceType, relation.SourceId)),
            target = entries.GetValueOrDefault(new(relation.TargetType, relation.TargetId))
        }).Where(edge => edge.source is not null && edge.target is not null).ToArray();
        var scratchpad = await Edges(db, boardId).AsNoTracking().OrderBy(edge => edge.Id).Select(edge => ScratchpadCard(edge)).ToListAsync(ct);
        var eventIds = nodes.Where(node => node.NodeKind == LoreBoardNodeKind.Entity && node.EntityType == WorldEntityType.Event)
            .Select(node => node.EntityId!.Value).Distinct().ToArray();
        var eventSorts = eventIds.Length == 0 ? [] : await db.WorldEvents.AsNoTracking()
            .Where(item => item.WorldId == worldId && item.IsActive && eventIds.Contains(item.Id))
            .Select(item => item.SortOrder).ToListAsync(ct);
        var sortValues = relations
            .SelectMany(relation => new double?[] { relation.StartSortOrder, relation.EndSortOrder })
            .Where(value => value is not null).Select(value => value!.Value)
            .Concat(eventSorts).ToArray();
        return Results.Ok(new
        {
            board.Id, board.WorldId, board.Title, board.Description, board.IsDefault, board.TemplateType,
            viewportJson = ConnectedLore.ReadJson(board.ViewportJson),
            bookmarksJson = ConnectedLore.ReadJson(board.BookmarksJson),
            nodes = nodes.Select(node =>
            {
                if (node.NodeKind == LoreBoardNodeKind.Entity && entries.TryGetValue(Key(node), out var entry))
                {
                    object? extras = node.EntityType switch
                    {
                        WorldEntityType.Event when eventExtras.TryGetValue(node.EntityId!.Value, out var ev) => ev,
                        WorldEntityType.Chapter when chapterExtras.TryGetValue(node.EntityId!.Value, out var ch) => ch,
                        _ => null
                    };
                    return Card(node, EntityCard(entry, extras));
                }
                if (node.NodeKind == LoreBoardNodeKind.Portal && node.TargetBoardId is { } target &&
                    portals.TryGetValue(target, out var portal))
                    return Card(node, portal: portal);
                if (node.NodeKind == LoreBoardNodeKind.MapSnippet && maps.TryGetValue(node.Id, out var map))
                    return Card(node, mapSnippet: map);
                return Card(node);
            }).ToArray(),
            edges,
            scratchpadEdges = scratchpad,
            timelineMeta = sortValues.Length == 0 ? null : new { minSortOrder = sortValues.Min(), maxSortOrder = sortValues.Max() }
        });
    }

    private static Task<IResult> Update(Guid worldId, Guid boardId, BoardWrite input, ClaimsPrincipal user, AfsanDbContext db,
        CancellationToken ct) => InTransaction(db, async () =>
    {
        var board = await OwnedBoard(db, user, worldId, boardId).SingleOrDefaultAsync(ct);
        if (board is null) return Results.NotFound();
        if (!ValidBoard(input)) return Invalid("عنوان یا توضیحات تخته نامعتبر است.");
        board.Title = input.Title!.Trim();
        board.Description = input.Description?.Trim();
        await db.SaveChangesAsync(ct);
        return Results.Ok(Metadata(board));
    }, ct);

    private static Task<IResult> Deactivate(Guid worldId, Guid boardId, ClaimsPrincipal user, AfsanDbContext db,
        CancellationToken ct) => InTransaction(db, async () =>
    {
        var board = await OwnedBoard(db, user, worldId, boardId).SingleOrDefaultAsync(ct);
        if (board is null) return Results.NotFound();
        board.IsActive = false;
        await db.SaveChangesAsync(ct);
        if (board.IsDefault)
        {
            var next = await Boards(db, worldId).OrderBy(item => item.Title).ThenBy(item => item.Id).FirstOrDefaultAsync(ct);
            if (next is not null)
            {
                next.IsDefault = true;
                await db.SaveChangesAsync(ct);
            }
        }
        return Results.NoContent();
    }, ct);

    private static Task<IResult> SaveLayout(Guid worldId, Guid boardId, LayoutWrite input, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        var board = await OwnedBoard(db, user, worldId, boardId).SingleOrDefaultAsync(ct);
        if (board is null) return Results.NotFound();
        if (input.Nodes is null || input.Nodes.Any(node => node is null || node.Id == Guid.Empty ||
                !ValidPosition(node.X, node.Y, node.Width, node.Height)) ||
            input.ViewportJson is { } camera && (!ValidPosition(camera.X, camera.Y, null, null) || camera.Zoom is not (>= .1 and <= 4)))
            return Invalid("چیدمان تخته نامعتبر است.");
        var positions = input.Nodes.OfType<NodePosition>().DistinctBy(node => node.Id).ToDictionary(node => node.Id);
        if (positions.Count != input.Nodes.Length) return Invalid("کارت تکراری در چیدمان وجود دارد.");
        if (positions.Count > 0)
        {
            var ids = positions.Keys.ToArray();
            var nodes = await db.LoreBoardNodes.Where(node => node.BoardId == boardId && ids.Contains(node.Id)).ToListAsync(ct);
            if (nodes.Count != positions.Count) return Invalid("همهٔ کارت‌ها باید متعلق به این تخته باشند.");
            foreach (var node in nodes.Where(node => node.IsActive))
            {
                var position = positions[node.Id];
                (node.X, node.Y) = (position.X, position.Y);
                if (node.NodeKind != LoreBoardNodeKind.Entity) (node.Width, node.Height) = (position.Width, position.Height);
            }
        }
        if (input.ViewportJson is { } viewport) board.ViewportJson = JsonSerializer.Serialize(viewport, Json);
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }, ct);

    private static Task<IResult> SaveBookmarks(Guid worldId, Guid boardId, BookmarkItem?[]? bookmarks, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        var board = await OwnedBoard(db, user, worldId, boardId).SingleOrDefaultAsync(ct);
        if (board is null) return Results.NotFound();
        if (bookmarks is null || bookmarks.Any(item => item is null || string.IsNullOrWhiteSpace(item.Id) ||
                item.Id.Length > 64 || string.IsNullOrWhiteSpace(item.Title) || item.Title.Trim().Length > 120 ||
                !ValidPosition(item.X, item.Y, null, null) || item.Zoom is not (>= .1 and <= 4)))
            return Invalid("نشانک‌های نما نامعتبر هستند.");
        var cleaned = bookmarks.OfType<BookmarkItem>().Select(item => new
        {
            id = item.Id.Trim(), title = item.Title.Trim(), x = item.X, y = item.Y, zoom = item.Zoom
        }).DistinctBy(item => item.id).ToArray();
        if (cleaned.Length != bookmarks.Length || cleaned.Length > 40) return Invalid("نشانک‌های نما نامعتبر هستند.");
        board.BookmarksJson = cleaned.Length == 0 ? null : JsonSerializer.Serialize(cleaned, Json);
        await db.SaveChangesAsync(ct);
        return Results.Ok(ConnectedLore.ReadJson(board.BookmarksJson) ?? (object)Array.Empty<object>());
    }, ct);

    private static async Task<IResult> UploadMedia(Guid worldId, Guid boardId, HttpContext context, ClaimsPrincipal user,
        AfsanDbContext db, IllustrationFiles files, CancellationToken ct)
    {
        if (!await OwnedBoard(db, user, worldId, boardId).AnyAsync(ct)) return Results.NotFound();
        if (!context.Request.HasFormContentType) return Results.BadRequest();
        var form = await context.Request.ReadFormAsync(ct);
        var upload = form.Files.GetFile("image");
        if (upload is null || upload.Length is < 32 or > 2_000_000) return InvalidImage();
        var bytes = new byte[(int)upload.Length];
        await using (var stream = upload.OpenReadStream()) await stream.ReadExactlyAsync(bytes, ct);
        if (!IllustrationImages.TryDescribe(bytes, out var mime, out var width, out var height) ||
            width is < 1 or > 4096 || height is < 1 or > 4096) return InvalidImage();
        var uid = user.UserId();
        var file = await files.SaveAsync(uid, Guid.NewGuid(), bytes, mime == "image/png" ? ".png" : ".jpg", ct);
        var url = $"/api/worlds/{worldId}/boards/{boardId}/media/{file}";
        return Results.Ok(new { url, width, height });
    }

    private static async Task<IResult> GetMedia(Guid worldId, Guid boardId, string fileName, HttpContext context,
        ClaimsPrincipal user, AfsanDbContext db, IllustrationFiles files, CancellationToken ct)
    {
        if (!await OwnedBoard(db, user, worldId, boardId).AnyAsync(ct)) return Results.NotFound();
        try
        {
            var path = files.PathFor(user.UserId(), fileName);
            if (!File.Exists(path)) return Results.NotFound();
            context.Response.Headers.CacheControl = "private, no-store";
            context.Response.Headers.XContentTypeOptions = "nosniff";
            return Results.File(path, fileName.EndsWith(".png", StringComparison.Ordinal) ? "image/png" : "image/jpeg");
        }
        catch (InvalidOperationException)
        {
            return Results.NotFound();
        }
    }

    private static Task<IResult> CreateNode(Guid worldId, Guid boardId, NodeCreate input, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        if (!await OwnedBoard(db, user, worldId, boardId).AnyAsync(ct)) return Results.NotFound();
        if (!Enum.IsDefined(input.NodeKind) || !ValidPosition(input.X, input.Y, input.Width, input.Height) ||
            !ValidContent(input.NodeKind, input.Color, input.Text)) return Invalid("نوع، موقعیت یا متن کارت نامعتبر است.");
        var displayMode = NormalizeDisplay(input.DisplayMode);
        if (displayMode is null) return Invalid("حالت نمایش کارت نامعتبر است.");

        ConnectedLore.Entry? entry = null;
        object? portal = null;
        object? mapSnippet = null;
        Guid? targetBoardId = null;
        string? mediaUrl = null;
        string? configJson = null;
        WorldEntityType? boundType = null;
        Guid? boundId = null;
        Guid? parentFrameId = input.ParentFrameId;

        if (parentFrameId is { } parent)
        {
            var frame = await Nodes(db, boardId).SingleOrDefaultAsync(node => node.Id == parent && node.NodeKind == LoreBoardNodeKind.GroupFrame, ct);
            if (frame is null) return Invalid("قاب والد نامعتبر است.");
        }

        if (input.NodeKind == LoreBoardNodeKind.Entity)
        {
            if (input.EntityType is not { } type || !Enum.IsDefined(type) || input.EntityId is not { } id || id == Guid.Empty || !Pinable(type))
                return Invalid("موجودیت کارت نامعتبر است.");
            if (HasProFields(input, allowParent: true)) return Invalid("کارت موجودیت فیلدهای اضافی ندارد.");
            var key = new EntityKey(type, id);
            if (!(await ConnectedLore.Resolve(db, worldId, [key], ct)).TryGetValue(key, out entry))
                return Invalid("موجودیت باید در همین جهان باشد.");
            var existing = await Nodes(db, boardId).SingleOrDefaultAsync(node => node.EntityType == type && node.EntityId == id, ct);
            if (existing is not null) return Results.Ok(Card(existing, EntityCard(entry)));
        }
        else if (input.NodeKind == LoreBoardNodeKind.Note)
        {
            if (input.EntityType is not null || input.EntityId is not null || input.TargetBoardId is not null ||
                input.BoundEntityType is not null || input.BoundEntityId is not null || input.MediaUrl is not null ||
                input.ConfigJson is not null)
                return Invalid("یادداشت فیلدهای اضافی ندارد.");
        }
        else if (input.NodeKind == LoreBoardNodeKind.GroupFrame)
        {
            if (input.EntityType is not null || input.EntityId is not null || input.TargetBoardId is not null || input.MediaUrl is not null)
                return Invalid("قاب گروه فیلدهای اضافی ندارد.");
            if (!await TryBind(db, worldId, input.BoundEntityType, input.BoundEntityId, ct))
                return Invalid("اتصال قاب به گروه یا مکان نامعتبر است.");
            boundType = input.BoundEntityType;
            boundId = input.BoundEntityId;
            configJson = NormalizeConfig(input.ConfigJson, optional: true);
            if (input.ConfigJson is not null && configJson is null) return Invalid("پیکربندی قاب نامعتبر است.");
        }
        else if (input.NodeKind == LoreBoardNodeKind.Portal)
        {
            if (input.EntityType is not null || input.EntityId is not null || input.BoundEntityType is not null ||
                input.BoundEntityId is not null || input.MediaUrl is not null)
                return Invalid("درگاه تخته فیلدهای اضافی ندارد.");
            if (input.TargetBoardId is not { } target || target == Guid.Empty || target == boardId)
                return Invalid("تخته مقصد درگاه نامعتبر است.");
            var targetBoard = await Boards(db, worldId).AsNoTracking().SingleOrDefaultAsync(item => item.Id == target, ct);
            if (targetBoard is null) return Invalid("تخته مقصد درگاه نامعتبر است.");
            targetBoardId = target;
            var count = await Nodes(db, target).CountAsync(ct);
            portal = new { targetBoardId = target, targetTitle = targetBoard.Title, nodeCount = count };
            configJson = NormalizeConfig(input.ConfigJson, optional: true);
            if (input.ConfigJson is not null && configJson is null) return Invalid("پیکربندی درگاه نامعتبر است.");
        }
        else if (input.NodeKind == LoreBoardNodeKind.Image)
        {
            if (input.EntityType is not null || input.EntityId is not null || input.TargetBoardId is not null ||
                input.BoundEntityType is not null || input.BoundEntityId is not null)
                return Invalid("تصویر مرجع فیلدهای اضافی ندارد.");
            mediaUrl = input.MediaUrl?.Trim();
            if (mediaUrl is not { Length: > 0 and <= 500 }) return Invalid("آدرس تصویر نامعتبر است.");
            configJson = NormalizeConfig(input.ConfigJson, optional: true);
            if (input.ConfigJson is not null && configJson is null) return Invalid("پیکربندی تصویر نامعتبر است.");
        }
        else if (input.NodeKind == LoreBoardNodeKind.MapSnippet)
        {
            if (input.EntityType is not null || input.EntityId is not null || input.TargetBoardId is not null ||
                input.BoundEntityType is not null || input.BoundEntityId is not null || input.MediaUrl is not null)
                return Invalid("برش نقشه فیلدهای اضافی ندارد.");
            configJson = NormalizeConfig(input.ConfigJson, optional: false);
            if (configJson is null || !TryReadMapConfig(configJson, out var mapId, out var meta))
                return Invalid("پیکربندی برش نقشه نامعتبر است.");
            var map = await db.Maps.AsNoTracking().SingleOrDefaultAsync(item =>
                item.Id == mapId && item.WorldId == worldId && !item.IsTemplate, ct);
            if (map is null) return Invalid("نقشه انتخاب‌شده در این جهان نیست.");
            mapSnippet = new { mapId, map.Title, map.ThumbnailUrl, map.Width, map.Height, config = meta };
        }
        else return Invalid("نوع کارت نامعتبر است.");

        var node = new LoreBoardNode
        {
            Id = Guid.NewGuid(), BoardId = boardId, NodeKind = input.NodeKind, EntityType = input.EntityType, EntityId = input.EntityId,
            X = input.X, Y = input.Y, Width = input.Width, Height = input.Height, Color = input.Color, Text = input.Text,
            DisplayMode = displayMode, ParentFrameId = parentFrameId, BoundEntityType = boundType, BoundEntityId = boundId,
            TargetBoardId = targetBoardId, MediaUrl = mediaUrl, ConfigJson = configJson
        };
        db.LoreBoardNodes.Add(node);
        await db.SaveChangesAsync(ct);
        return Results.Created($"/api/worlds/{worldId}/boards/{boardId}/nodes/{node.Id}",
            Card(node, entry is null ? null : EntityCard(entry), portal, mapSnippet));
    }, ct);

    private static Task<IResult> UpdateNode(Guid worldId, Guid boardId, Guid nodeId, NodeWrite input, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        if (!await OwnedBoard(db, user, worldId, boardId).AnyAsync(ct)) return Results.NotFound();
        var node = await Nodes(db, boardId).SingleOrDefaultAsync(item => item.Id == nodeId, ct);
        if (node is null) return Results.NotFound();
        var color = input.Color ?? node.Color;
        var text = input.Text ?? node.Text;
        var (x, y, width, height) = (input.X ?? node.X, input.Y ?? node.Y, input.Width ?? node.Width, input.Height ?? node.Height);
        if (!ValidContent(node.NodeKind, color, text) || !ValidPosition(x, y, width, height))
            return Invalid("رنگ، متن یا موقعیت کارت نامعتبر است.");
        var displayMode = input.DisplayMode is null ? node.DisplayMode : NormalizeDisplay(input.DisplayMode);
        if (displayMode is null) return Invalid("حالت نمایش کارت نامعتبر است.");
        if (input.ParentFrameId is { } parent)
        {
            if (parent == node.Id) return Invalid("قاب والد نامعتبر است.");
            var frame = await Nodes(db, boardId).SingleOrDefaultAsync(item => item.Id == parent && item.NodeKind == LoreBoardNodeKind.GroupFrame, ct);
            if (frame is null) return Invalid("قاب والد نامعتبر است.");
            node.ParentFrameId = parent;
        }
        else if (input.ParentFrameId == Guid.Empty) node.ParentFrameId = null;

        if (node.NodeKind == LoreBoardNodeKind.GroupFrame && (input.BoundEntityType is not null || input.BoundEntityId is not null))
        {
            WorldEntityType? boundType = input.BoundEntityType;
            Guid? boundId = input.BoundEntityId;
            if (input.BoundEntityId == Guid.Empty) { boundType = null; boundId = null; }
            else if (boundType is null) boundType = node.BoundEntityType;
            if (!await TryBind(db, worldId, boundType, boundId, ct)) return Invalid("اتصال قاب به گروه یا مکان نامعتبر است.");
            node.BoundEntityType = boundType;
            node.BoundEntityId = boundId;
        }
        if (node.NodeKind == LoreBoardNodeKind.Portal && input.TargetBoardId is { } target)
        {
            if (target == boardId || !await Boards(db, worldId).AnyAsync(item => item.Id == target, ct))
                return Invalid("تخته مقصد درگاه نامعتبر است.");
            node.TargetBoardId = target;
        }
        if (node.NodeKind == LoreBoardNodeKind.Image && input.MediaUrl is not null)
        {
            var media = input.MediaUrl.Trim();
            if (media.Length is 0 or > 500) return Invalid("آدرس تصویر نامعتبر است.");
            node.MediaUrl = media;
        }
        if (input.ConfigJson is not null)
        {
            var optional = node.NodeKind != LoreBoardNodeKind.MapSnippet;
            var config = NormalizeConfig(input.ConfigJson, optional);
            if (config is null && !(optional && input.ConfigJson is "")) return Invalid("پیکربندی کارت نامعتبر است.");
            if (node.NodeKind == LoreBoardNodeKind.MapSnippet)
            {
                if (config is null || !TryReadMapConfig(config, out var mapId, out _))
                    return Invalid("پیکربندی برش نقشه نامعتبر است.");
                if (!await db.Maps.AnyAsync(item => item.Id == mapId && item.WorldId == worldId && !item.IsTemplate, ct))
                    return Invalid("نقشه انتخاب‌شده در این جهان نیست.");
            }
            node.ConfigJson = string.IsNullOrWhiteSpace(config) ? null : config;
        }

        (node.Color, node.Text) = (color, text);
        (node.X, node.Y, node.Width, node.Height) = (x, y, width, height);
        node.DisplayMode = displayMode;
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }, ct);

    private static Task<IResult> DeactivateNode(Guid worldId, Guid boardId, Guid nodeId, ClaimsPrincipal user, AfsanDbContext db,
        CancellationToken ct) => InTransaction(db, async () =>
    {
        if (!await OwnedBoard(db, user, worldId, boardId).AnyAsync(ct)) return Results.NotFound();
        var updated = await Nodes(db, boardId).Where(node => node.Id == nodeId)
            .ExecuteUpdateAsync(setters => setters.SetProperty(node => node.IsActive, false), ct);
        if (updated == 0) return Results.NotFound();
        await Edges(db, boardId).Where(edge => edge.SourceNodeId == nodeId || edge.TargetNodeId == nodeId)
            .ExecuteUpdateAsync(setters => setters.SetProperty(edge => edge.IsActive, false), ct);
        await Nodes(db, boardId).Where(node => node.ParentFrameId == nodeId)
            .ExecuteUpdateAsync(setters => setters.SetProperty(node => node.ParentFrameId, (Guid?)null), ct);
        return Results.NoContent();
    }, ct);

    private static async Task<IResult> ExpandNode(Guid worldId, Guid boardId, Guid nodeId, string? mode,
        ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct)
    {
        if (!await OwnedBoard(db, user, worldId, boardId).AnyAsync(ct)) return Results.NotFound();
        var node = await Nodes(db, boardId).AsNoTracking()
            .SingleOrDefaultAsync(item => item.Id == nodeId && item.NodeKind == LoreBoardNodeKind.Entity, ct);
        if (node?.EntityType is not { } type || node.EntityId is not { } id) return Results.NotFound();
        var key = new EntityKey(type, id);
        var onBoard = await Nodes(db, boardId).AsNoTracking()
            .Where(item => item.NodeKind == LoreBoardNodeKind.Entity && item.EntityType != null && item.EntityId != null)
            .Select(item => new { item.EntityType, item.EntityId }).ToListAsync(ct);
        var occupied = onBoard.Select(item => new EntityKey(item.EntityType!.Value, item.EntityId!.Value)).ToHashSet();
        HashSet<EntityKey> candidates;
        if (string.Equals(mode, "chapters", StringComparison.OrdinalIgnoreCase))
            candidates = await ChapterNeighbors(db, worldId, key, ct);
        else if (mode is null || string.Equals(mode, "relations", StringComparison.OrdinalIgnoreCase))
        {
            var relations = await ConnectedLore.Relations(db, worldId, key).AsNoTracking().ToListAsync(ct);
            candidates = relations.Select(relation =>
                relation.SourceType == key.Type && relation.SourceId == key.Id
                    ? new EntityKey(relation.TargetType, relation.TargetId)
                    : new EntityKey(relation.SourceType, relation.SourceId)).Where(item => Pinable(item.Type)).ToHashSet();
        }
        else return Invalid("حالت گسترش کارت نامعتبر است.");

        var missing = candidates.Where(item => !occupied.Contains(item)).ToArray();
        var entries = await ConnectedLore.Resolve(db, worldId, missing, ct);
        return Results.Ok(entries.Values.OrderBy(item => item.Name).ThenBy(item => item.Type).ThenBy(item => item.Id)
            .Select(item => EntityCard(item)).ToArray());
    }

    private static Task<IResult> CreateScratchpad(Guid worldId, Guid boardId, ScratchpadWrite input, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        if (!await OwnedBoard(db, user, worldId, boardId).AnyAsync(ct)) return Results.NotFound();
        if (input.SourceNodeId == Guid.Empty || input.TargetNodeId == Guid.Empty || input.SourceNodeId == input.TargetNodeId)
            return Invalid("گره‌های یال موقت نامعتبر هستند.");
        var stroke = string.IsNullOrWhiteSpace(input.StrokeStyle) ? "dashed" : input.StrokeStyle.Trim();
        if (!StrokeStyles.Contains(stroke) || (input.Label?.Trim().Length ?? 0) > 200 || (input.Color?.Trim().Length ?? 0) > 32)
            return Invalid("ویژگی‌های یال موقت نامعتبر است.");
        var ends = await Nodes(db, boardId).Where(node => node.Id == input.SourceNodeId || node.Id == input.TargetNodeId)
            .Select(node => node.Id).ToListAsync(ct);
        if (ends.Count != 2) return Invalid("گره‌های یال موقت باید روی همین تخته باشند.");
        var edge = new LoreBoardEdge
        {
            Id = Guid.NewGuid(), BoardId = boardId, SourceNodeId = input.SourceNodeId, TargetNodeId = input.TargetNodeId,
            Label = input.Label?.Trim(), Color = input.Color?.Trim(), StrokeStyle = stroke, IsBidirectional = input.IsBidirectional
        };
        db.LoreBoardEdges.Add(edge);
        await db.SaveChangesAsync(ct);
        return Results.Created($"/api/worlds/{worldId}/boards/{boardId}/scratchpad-edges/{edge.Id}", ScratchpadCard(edge));
    }, ct);

    private static Task<IResult> UpdateScratchpad(Guid worldId, Guid boardId, Guid edgeId, ScratchpadUpdate input,
        ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        if (!await OwnedBoard(db, user, worldId, boardId).AnyAsync(ct)) return Results.NotFound();
        var edge = await Edges(db, boardId).SingleOrDefaultAsync(item => item.Id == edgeId, ct);
        if (edge is null) return Results.NotFound();
        if (input.StrokeStyle is { } stroke && !StrokeStyles.Contains(stroke.Trim())) return Invalid("سبک خط نامعتبر است.");
        if ((input.Label?.Trim().Length ?? 0) > 200 || (input.Color?.Trim().Length ?? 0) > 32)
            return Invalid("ویژگی‌های یال موقت نامعتبر است.");
        if (input.Label is not null) edge.Label = input.Label.Trim();
        if (input.Color is not null) edge.Color = string.IsNullOrWhiteSpace(input.Color) ? null : input.Color.Trim();
        if (input.StrokeStyle is not null) edge.StrokeStyle = input.StrokeStyle.Trim();
        if (input.IsBidirectional is { } bidirectional) edge.IsBidirectional = bidirectional;
        await db.SaveChangesAsync(ct);
        return Results.Ok(ScratchpadCard(edge));
    }, ct);

    private static Task<IResult> DeactivateScratchpad(Guid worldId, Guid boardId, Guid edgeId, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        if (!await OwnedBoard(db, user, worldId, boardId).AnyAsync(ct)) return Results.NotFound();
        var updated = await Edges(db, boardId).Where(edge => edge.Id == edgeId)
            .ExecuteUpdateAsync(setters => setters.SetProperty(edge => edge.IsActive, false), ct);
        return updated == 0 ? Results.NotFound() : Results.NoContent();
    }, ct);

    private static async Task<Dictionary<Guid, object>> PortalMeta(AfsanDbContext db, Guid worldId, List<LoreBoardNode> nodes,
        CancellationToken ct)
    {
        var ids = nodes.Where(node => node.NodeKind == LoreBoardNodeKind.Portal && node.TargetBoardId is not null)
            .Select(node => node.TargetBoardId!.Value).Distinct().ToArray();
        if (ids.Length == 0) return [];
        var boards = await db.LoreBoards.AsNoTracking()
            .Where(board => board.WorldId == worldId && board.IsActive && ids.Contains(board.Id))
            .Select(board => new { board.Id, board.Title }).ToListAsync(ct);
        var counts = await db.LoreBoardNodes.AsNoTracking()
            .Where(node => node.IsActive && ids.Contains(node.BoardId))
            .GroupBy(node => node.BoardId).Select(group => new { BoardId = group.Key, Count = group.Count() })
            .ToDictionaryAsync(item => item.BoardId, item => item.Count, ct);
        return boards.ToDictionary(board => board.Id, board => (object)new
        {
            targetBoardId = board.Id, targetTitle = board.Title, nodeCount = counts.GetValueOrDefault(board.Id)
        });
    }

    private static async Task<Dictionary<Guid, object>> MapSnippetMeta(AfsanDbContext db, Guid worldId, List<LoreBoardNode> nodes,
        CancellationToken ct)
    {
        var result = new Dictionary<Guid, object>();
        foreach (var node in nodes.Where(item => item.NodeKind == LoreBoardNodeKind.MapSnippet))
        {
            if (!TryReadMapConfig(node.ConfigJson, out var mapId, out var meta)) continue;
            var map = await db.Maps.AsNoTracking().SingleOrDefaultAsync(item =>
                item.Id == mapId && item.WorldId == worldId && !item.IsTemplate, ct);
            if (map is null) continue;
            result[node.Id] = new { mapId, map.Title, map.ThumbnailUrl, map.Width, map.Height, config = meta };
        }
        return result;
    }

    private static async Task<Dictionary<Guid, object>> EventExtras(AfsanDbContext db, Guid worldId, List<LoreBoardNode> nodes,
        CancellationToken ct)
    {
        var ids = nodes.Where(node => node.NodeKind == LoreBoardNodeKind.Entity && node.EntityType == WorldEntityType.Event)
            .Select(node => node.EntityId!.Value).ToArray();
        if (ids.Length == 0) return [];
        var rows = await db.WorldEvents.AsNoTracking()
            .Where(item => item.WorldId == worldId && item.IsActive && ids.Contains(item.Id))
            .Select(item => new { item.Id, item.SortOrder, item.Era, item.DateLabel, item.Category, item.Color })
            .ToListAsync(ct);
        return rows.ToDictionary(item => item.Id, item => (object)new
        {
            sortOrder = item.SortOrder, era = item.Era, dateLabel = item.DateLabel, category = item.Category, color = item.Color
        });
    }

    private static async Task<Dictionary<Guid, object>> ChapterExtras(AfsanDbContext db, Guid worldId, List<LoreBoardNode> nodes,
        CancellationToken ct)
    {
        var ids = nodes.Where(node => node.NodeKind == LoreBoardNodeKind.Entity && node.EntityType == WorldEntityType.Chapter)
            .Select(node => node.EntityId!.Value).ToArray();
        if (ids.Length == 0) return [];
        var rows = await db.Chapters.AsNoTracking()
            .Where(item => item.WorldId == worldId && item.IsActive && ids.Contains(item.Id))
            .Select(item => new { item.Id, item.StoryId, item.OrderIndex, item.Status })
            .ToListAsync(ct);
        return rows.ToDictionary(item => item.Id, item => (object)new
        {
            storyId = item.StoryId, orderIndex = item.OrderIndex, status = item.Status
        });
    }

    private static async Task<HashSet<EntityKey>> ChapterNeighbors(AfsanDbContext db, Guid worldId, EntityKey key,
        CancellationToken ct)
    {
        var chapters = db.Chapters.AsNoTracking().Where(chapter => chapter.WorldId == worldId && chapter.IsActive && chapter.Story!.IsActive);
        var related = key.Type switch
        {
            WorldEntityType.Character => chapters.Where(chapter => chapter.PovCharacterId == key.Id),
            WorldEntityType.Place => chapters.Where(chapter => chapter.PlaceId == key.Id),
            WorldEntityType.Event => chapters.Where(chapter => chapter.TimelineEventId == key.Id),
            WorldEntityType.Chapter => chapters.Where(chapter => chapter.Id == key.Id),
            _ => chapters.Where(_ => false)
        };
        var chapterIds = await related.Select(chapter => chapter.Id).ToListAsync(ct);
        if (chapterIds.Count == 0 && key.Type is WorldEntityType.Character or WorldEntityType.Place or WorldEntityType.Group)
        {
            chapterIds = await db.EntityMentions.AsNoTracking()
                .Where(mention => mention.WorldId == worldId && mention.TargetType == key.Type && mention.TargetId == key.Id &&
                    mention.SourceType == WorldEntityType.Chapter)
                .Select(mention => mention.SourceId).Distinct().ToListAsync(ct);
        }
        var result = new HashSet<EntityKey>();
        if (chapterIds.Count == 0) return result;
        var rows = await db.Chapters.AsNoTracking()
            .Where(chapter => chapterIds.Contains(chapter.Id))
            .Select(chapter => new { chapter.Id, chapter.PovCharacterId, chapter.PlaceId, chapter.TimelineEventId })
            .ToListAsync(ct);
        foreach (var row in rows)
        {
            result.Add(new EntityKey(WorldEntityType.Chapter, row.Id));
            if (row.PovCharacterId is { } character) result.Add(new EntityKey(WorldEntityType.Character, character));
            if (row.PlaceId is { } place) result.Add(new EntityKey(WorldEntityType.Place, place));
            if (row.TimelineEventId is { } timeline) result.Add(new EntityKey(WorldEntityType.Event, timeline));
        }
        var mentions = await db.EntityMentions.AsNoTracking()
            .Where(mention => mention.WorldId == worldId && mention.SourceType == WorldEntityType.Chapter &&
                chapterIds.Contains(mention.SourceId) &&
                (mention.TargetType == WorldEntityType.Character || mention.TargetType == WorldEntityType.Place ||
                 mention.TargetType == WorldEntityType.Group || mention.TargetType == WorldEntityType.Event ||
                 mention.TargetType == WorldEntityType.CustomEntity))
            .Select(mention => new { mention.TargetType, mention.TargetId }).ToListAsync(ct);
        foreach (var mention in mentions) result.Add(new EntityKey(mention.TargetType, mention.TargetId));
        result.Remove(key);
        return result.Where(item => Pinable(item.Type)).ToHashSet();
    }

    private static async Task<bool> TryBind(AfsanDbContext db, Guid worldId, WorldEntityType? type, Guid? id, CancellationToken ct)
    {
        if (type is null && id is null) return true;
        if (type is not (WorldEntityType.Place or WorldEntityType.Group) || id is null || id == Guid.Empty) return false;
        return (await ConnectedLore.Resolve(db, worldId, [new EntityKey(type.Value, id.Value)], ct)).Count == 1;
    }

    private static bool HasProFields(NodeCreate input, bool allowParent) =>
        input.TargetBoardId is not null || input.BoundEntityType is not null || input.BoundEntityId is not null ||
        input.MediaUrl is not null || input.ConfigJson is not null || (!allowParent && input.ParentFrameId is not null);

    private static string? NormalizeDisplay(string? value)
    {
        var mode = string.IsNullOrWhiteSpace(value) ? "standard" : value.Trim();
        return DisplayModes.Contains(mode) ? mode : null;
    }

    private static string? NormalizeConfig(string? raw, bool optional)
    {
        if (string.IsNullOrWhiteSpace(raw)) return optional ? null : null;
        try
        {
            using var document = JsonDocument.Parse(raw);
            return document.RootElement.GetRawText();
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private static bool TryReadMapConfig(string? raw, out Guid mapId, out object meta)
    {
        mapId = Guid.Empty;
        meta = new { x = 0d, y = 0d, zoom = 1d };
        if (string.IsNullOrWhiteSpace(raw)) return false;
        try
        {
            using var document = JsonDocument.Parse(raw);
            var root = document.RootElement;
            if (!root.TryGetProperty("mapId", out var mapValue) ||
                !Guid.TryParse(mapValue.GetString(), out mapId) || mapId == Guid.Empty)
                return false;
            var x = root.TryGetProperty("x", out var xValue) && xValue.TryGetDouble(out var xNumber) ? xNumber : 0;
            var y = root.TryGetProperty("y", out var yValue) && yValue.TryGetDouble(out var yNumber) ? yNumber : 0;
            var zoom = root.TryGetProperty("zoom", out var zoomValue) && zoomValue.TryGetDouble(out var zoomNumber) ? zoomNumber : 1;
            if (zoom is < .1 or > 8) return false;
            meta = new { x, y, zoom };
            return true;
        }
        catch (JsonException)
        {
            return false;
        }
    }

    private static string TemplateTitle(string template) => template switch
    {
        "family_tree" => "شجره‌نامه",
        "faction_web" => "سیاست جناح‌ها",
        "mystery_board" => "تخته معما",
        "three_act_plot" => "ساختار سه‌پرده‌ای",
        _ => "تخته تازه"
    };

    private static IEnumerable<LoreBoardNode> TemplateSeeds(string template, Guid boardId) => template switch
    {
        "family_tree" =>
        [
            Frame(boardId, "نسل اول", -120, -40, 520, 260, "amber"),
            Frame(boardId, "نسل دوم", -120, 280, 520, 260, "emerald"),
            Note(boardId, "یادداشت خون و وراثت", 460, 40, "violet")
        ],
        "faction_web" =>
        [
            Frame(boardId, "قدرت مرکزی", -80, -20, 480, 240, "sky"),
            Frame(boardId, "ائتلاف‌ها", 460, -20, 480, 240, "emerald"),
            Frame(boardId, "دشمنان", 190, 300, 480, 240, "violet"),
            Note(boardId, "پیمان‌ها و خیانت‌ها را اینجا بنویسید", -80, 320, "amber")
        ],
        "mystery_board" =>
        [
            Frame(boardId, "سرنخ‌ها", -160, -40, 420, 300, "amber"),
            Frame(boardId, "مظنونین", 320, -40, 420, 300, "violet"),
            Frame(boardId, "سؤال‌های باز", 80, 320, 420, 260, "slate"),
            Note(boardId, "چه چیزی هنوز ثابت نشده؟", -160, 320, "sky")
        ],
        "three_act_plot" =>
        [
            Frame(boardId, "پردهٔ اول", -200, 0, 360, 420, "sky"),
            Frame(boardId, "پردهٔ دوم", 220, 0, 360, 420, "amber"),
            Frame(boardId, "پردهٔ سوم", 640, 0, 360, 420, "emerald"),
            Note(boardId, "نقطه عطف میانی", 220, 460, "violet")
        ],
        _ => []
    };

    private static LoreBoardNode Frame(Guid boardId, string title, double x, double y, double w, double h, string color) => new()
    {
        Id = Guid.NewGuid(), BoardId = boardId, NodeKind = LoreBoardNodeKind.GroupFrame, X = x, Y = y, Width = w, Height = h,
        Color = color, Text = title, DisplayMode = "standard"
    };

    private static LoreBoardNode Note(Guid boardId, string text, double x, double y, string color) => new()
    {
        Id = Guid.NewGuid(), BoardId = boardId, NodeKind = LoreBoardNodeKind.Note, X = x, Y = y, Width = 240, Height = 140,
        Color = color, Text = text, DisplayMode = "standard"
    };

    private static bool ValidBoard(BoardWrite input) => input.Title?.Trim().Length is > 0 and <= 200 && !(input.Description?.Trim().Length > 500);
    private static bool ValidPosition(double x, double y, double? width, double? height) =>
        x is >= -1e8 and <= 1e8 && y is >= -1e8 and <= 1e8 &&
        width is null or (>= 1 and <= 10000) && height is null or (>= 1 and <= 10000);
    private static bool ValidContent(LoreBoardNodeKind kind, string? color, string? text) =>
        kind == LoreBoardNodeKind.Entity ? color is null && text is null :
        (color is null or "amber" or "emerald" or "violet" or "sky" or "slate") &&
        (text?.Length ?? 0) <= (kind is LoreBoardNodeKind.GroupFrame or LoreBoardNodeKind.Portal ? 200 : 16000);
    private static IResult Invalid(string message) => Results.BadRequest(new { message });
    private static IResult InvalidImage() =>
        Results.BadRequest(new { message = "تصویر باید PNG یا JPG، تا ۲ مگابایت و حداکثر ۴۰۹۶ در ۴۰۹۶ پیکسل باشد." });

    internal static bool ValidStylePreset(string? preset) =>
        string.IsNullOrWhiteSpace(preset) || StylePresets.Contains(preset.Trim());
}
