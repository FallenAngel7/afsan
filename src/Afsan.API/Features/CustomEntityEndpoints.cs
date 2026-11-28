using System.Security.Claims;
using System.Text.Json;
using Afsan.Domain.Entities;
using Afsan.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using static Afsan.API.Features.WorldEndpoints;

namespace Afsan.API.Features;

public static class CustomEntityEndpoints
{
    public sealed record TypeWrite(string? Name, string? SingularName, string? Icon, string? Color,
        JsonElement? AttributeSchemaJson, int? SortOrder);
    public sealed record ReorderWrite(Guid[]? OrderedIds);
    public sealed record EntityWrite(Guid? CustomEntityTypeId, string? Name, string? Subtitle, string? Summary,
        JsonElement? ContentJson, JsonElement? AttributesJson, string? Version);

    public static void MapCustomEntities(this WebApplication app)
    {
        var world = app.MapGroup("/api/worlds/{worldId:guid}").RequireAuthorization();
        var types = world.MapGroup("/custom-types");
        types.MapGet("", ListTypes);
        types.MapPost("", CreateType);
        types.MapPut("/reorder", ReorderTypes);
        types.MapPut("/{typeId:guid}", UpdateType);
        types.MapDelete("/{typeId:guid}", DeactivateType);

        var entities = world.MapGroup("/custom-entities");
        entities.MapGet("", ListEntities);
        entities.MapPost("", CreateEntity);
        entities.MapGet("/{id:guid}", GetEntity);
        entities.MapPut("/{id:guid}", UpdateEntity);
        entities.MapDelete("/{id:guid}", DeactivateEntity);

        world.MapGet("/analytics", GetAnalytics);
    }

    private static IQueryable<CustomEntityType> ActiveTypes(AfsanDbContext db, Guid worldId) =>
        db.CustomEntityTypes.Where(t => t.WorldId == worldId && t.IsActive);

    private static IQueryable<CustomEntity> ActiveEntities(AfsanDbContext db, Guid worldId) =>
        db.CustomEntities.Where(e => e.WorldId == worldId && e.IsActive && e.CustomEntityType!.IsActive);

    private static async Task<IResult> ListTypes(Guid worldId, ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct)
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        var rows = await ActiveTypes(db, worldId).AsNoTracking()
            .OrderBy(t => t.SortOrder).ThenBy(t => t.Id)
            .Select(t => new
            {
                t.Id, t.Name, t.SingularName, t.Icon, t.Color, t.SortOrder,
                attributeSchemaJson = ConnectedLore.ReadJson(t.AttributeSchemaJson),
                entityCount = db.CustomEntities.Count(e => e.CustomEntityTypeId == t.Id && e.IsActive)
            }).ToListAsync(ct);
        return Results.Ok(rows);
    }

    private static Task<IResult> CreateType(Guid worldId, TypeWrite input, ClaimsPrincipal user, AfsanDbContext db,
        CancellationToken ct) => InTransaction(db, async () =>
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        if (!ValidType(input, out var schema)) return InvalidType();
        var order = await ActiveTypes(db, worldId).Select(t => (int?)t.SortOrder).MaxAsync(ct) ?? -1;
        var entry = new CustomEntityType
        {
            Id = Guid.NewGuid(), WorldId = worldId, Name = input.Name!.Trim(), SingularName = input.SingularName!.Trim(),
            Icon = string.IsNullOrWhiteSpace(input.Icon) ? "Shapes" : input.Icon.Trim(),
            Color = string.IsNullOrWhiteSpace(input.Color) ? "#eac183" : input.Color.Trim(),
            AttributeSchemaJson = schema, SortOrder = order + 1
        };
        db.CustomEntityTypes.Add(entry);
        await db.SaveChangesAsync(ct);
        return Results.Created($"/api/worlds/{worldId}/custom-types/{entry.Id}", new { entry.Id });
    }, ct);

    private static Task<IResult> UpdateType(Guid worldId, Guid typeId, TypeWrite input, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        var entry = await ActiveTypes(db, worldId).SingleOrDefaultAsync(t => t.Id == typeId, ct);
        if (entry is null) return Results.NotFound();
        if (!ValidType(input, out var schema)) return InvalidType();
        entry.Name = input.Name!.Trim();
        entry.SingularName = input.SingularName!.Trim();
        if (input.Icon is not null) entry.Icon = string.IsNullOrWhiteSpace(input.Icon) ? "Shapes" : input.Icon.Trim();
        if (input.Color is not null) entry.Color = string.IsNullOrWhiteSpace(input.Color) ? "#eac183" : input.Color.Trim();
        if (input.AttributeSchemaJson is not null) entry.AttributeSchemaJson = schema;
        if (input.SortOrder is { } sort) entry.SortOrder = sort;
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }, ct);

    private static Task<IResult> ReorderTypes(Guid worldId, ReorderWrite input, ClaimsPrincipal user, AfsanDbContext db,
        CancellationToken ct) => InTransaction(db, async () =>
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        if (input.OrderedIds is null || input.OrderedIds.Length == 0 ||
            input.OrderedIds.Distinct().Count() != input.OrderedIds.Length)
            return Results.BadRequest(new { message = "ترتیب انواع نامعتبر است." });
        var rows = await ActiveTypes(db, worldId).ToListAsync(ct);
        if (rows.Count != input.OrderedIds.Length || rows.Any(t => !input.OrderedIds.Contains(t.Id)))
            return Results.BadRequest(new { message = "ترتیب انواع نامعتبر است." });
        for (var i = 0; i < input.OrderedIds.Length; i++)
            rows.Single(t => t.Id == input.OrderedIds[i]).SortOrder = i;
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }, ct);

    private static Task<IResult> DeactivateType(Guid worldId, Guid typeId, ClaimsPrincipal user, AfsanDbContext db,
        CancellationToken ct) => InTransaction(db, async () =>
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        var entry = await ActiveTypes(db, worldId).SingleOrDefaultAsync(t => t.Id == typeId, ct);
        if (entry is null) return Results.NotFound();
        entry.IsActive = false;
        var entities = await ActiveEntities(db, worldId).Where(e => e.CustomEntityTypeId == typeId).ToListAsync(ct);
        foreach (var entity in entities)
        {
            entity.IsActive = false;
            await ConnectedLore.RemoveConnections(db, worldId, new(WorldEntityType.CustomEntity, entity.Id), ct);
        }
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }, ct);

    private static async Task<IResult> ListEntities(Guid worldId, Guid? customEntityTypeId, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct)
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        var query = ActiveEntities(db, worldId).AsNoTracking();
        if (customEntityTypeId is { } typeId) query = query.Where(e => e.CustomEntityTypeId == typeId);
        var rows = await query.OrderBy(e => e.Name).ThenBy(e => e.Id)
            .Select(e => new
            {
                e.Id, e.CustomEntityTypeId, e.Name, e.Subtitle, e.Summary, e.AvatarUrl,
                typeName = e.CustomEntityType!.Name, icon = e.CustomEntityType.Icon, color = e.CustomEntityType.Color
            }).ToListAsync(ct);
        return Results.Ok(rows);
    }

    private static async Task<IResult> GetEntity(Guid worldId, Guid id, ClaimsPrincipal user, AfsanDbContext db,
        CancellationToken ct)
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        var entity = await ActiveEntities(db, worldId).AsNoTracking().Include(e => e.CustomEntityType)
            .SingleOrDefaultAsync(e => e.Id == id, ct);
        if (entity is null) return Results.NotFound();
        var connections = await ConnectedLore.ReadLinks(db, worldId, new(WorldEntityType.CustomEntity, id), ct);
        var appearances = await ConnectedLore.Appearances(db, worldId, new(WorldEntityType.CustomEntity, id), ct);
        return Results.Ok(new
        {
            entity.Id, entity.CustomEntityTypeId, entity.Name, entity.Subtitle, entity.Summary, entity.Notes,
            version = Version(entity.Version), entity.AvatarUrl,
            typeName = entity.CustomEntityType!.Name, singularName = entity.CustomEntityType.SingularName,
            icon = entity.CustomEntityType.Icon, color = entity.CustomEntityType.Color,
            attributeSchemaJson = ConnectedLore.ReadJson(entity.CustomEntityType.AttributeSchemaJson),
            contentJson = ConnectedLore.ReadJson(entity.ContentJson),
            attributesJson = ConnectedLore.ReadJson(entity.AttributesJson),
            connections.Relations, connections.MentionedIn, appearances
        });
    }

    private static Task<IResult> CreateEntity(Guid worldId, EntityWrite input, ClaimsPrincipal user, AfsanDbContext db,
        CancellationToken ct) => InTransaction(db, async () =>
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        if (!ValidEntity(input)) return InvalidEntity();
        if (!await ActiveTypes(db, worldId).AnyAsync(t => t.Id == input.CustomEntityTypeId, ct))
            return Results.BadRequest(new { message = "نوع موجودیت سفارشی نامعتبر است." });
        var entity = new CustomEntity
        {
            Id = Guid.NewGuid(), WorldId = worldId, CustomEntityTypeId = input.CustomEntityTypeId!.Value
        };
        Apply(entity, input);
        if (!await ConnectedLore.Apply(db, worldId, new(WorldEntityType.CustomEntity, entity.Id), entity,
            input.Summary, input.ContentJson, input.AttributesJson, ct)) return ConnectedLore.Invalid();
        db.CustomEntities.Add(entity);
        await db.SaveChangesAsync(ct);
        return Results.Created($"/api/worlds/{worldId}/custom-entities/{entity.Id}", new { entity.Id });
    }, ct);

    private static Task<IResult> UpdateEntity(Guid worldId, Guid id, EntityWrite input, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        var entity = await ActiveEntities(db, worldId).SingleOrDefaultAsync(e => e.Id == id, ct);
        if (entity is null) return Results.NotFound();
        if (input.Version != Version(entity.Version)) return Stale();
        if (!ValidEntity(input)) return InvalidEntity();
        if (input.CustomEntityTypeId is { } typeId && typeId != entity.CustomEntityTypeId &&
            !await ActiveTypes(db, worldId).AnyAsync(t => t.Id == typeId, ct))
            return Results.BadRequest(new { message = "نوع موجودیت سفارشی نامعتبر است." });
        Apply(entity, input);
        if (!await ConnectedLore.Apply(db, worldId, new(WorldEntityType.CustomEntity, id), entity,
            input.Summary, input.ContentJson, input.AttributesJson, ct)) return ConnectedLore.Invalid();
        return await TrySave(db, ct) ? Results.NoContent() : Stale();
    }, ct);

    private static Task<IResult> DeactivateEntity(Guid worldId, Guid id, HttpContext context, AfsanDbContext db,
        CancellationToken ct) => InTransaction(db, async () =>
    {
        if (!await OwnsWorld(db, context.User.UserId(), worldId, ct)) return Results.NotFound();
        var entity = await ActiveEntities(db, worldId).SingleOrDefaultAsync(e => e.Id == id, ct);
        if (entity is null) return Results.NotFound();
        if (context.Request.Headers.IfMatch.ToString() != Version(entity.Version)) return Stale();
        entity.IsActive = false;
        await ConnectedLore.RemoveConnections(db, worldId, new(WorldEntityType.CustomEntity, id), ct);
        return await TrySave(db, ct) ? Results.NoContent() : Stale();
    }, ct);

    private static async Task<IResult> GetAnalytics(Guid worldId, ClaimsPrincipal user, AfsanDbContext db,
        CancellationToken ct)
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();

        var maps = db.Maps.AsNoTracking().Where(m => m.WorldId == worldId && !m.IsTemplate);
        var places = db.Places.AsNoTracking().Where(p => p.WorldId == worldId);
        var characters = db.Characters.AsNoTracking().Where(c => c.WorldId == worldId);
        var factions = db.Factions.AsNoTracking().Where(f => f.WorldId == worldId);
        var customs = ActiveEntities(db, worldId).AsNoTracking();
        var events = db.WorldEvents.AsNoTracking().Where(e => e.WorldId == worldId && e.IsActive);
        var stories = db.Stories.AsNoTracking().Where(s => s.WorldId == worldId && s.IsActive);
        var chapters = db.Chapters.AsNoTracking().Where(c => c.WorldId == worldId && c.IsActive && c.Story!.IsActive);
        var relations = db.EntityRelations.AsNoTracking().Where(r => r.WorldId == worldId && r.IsActive);
        var mentions = db.EntityMentions.AsNoTracking().Where(m => m.WorldId == worldId);

        var customByType = await ActiveTypes(db, worldId).AsNoTracking()
            .OrderBy(t => t.SortOrder).ThenBy(t => t.Id)
            .Select(t => new
            {
                t.Id, t.Name, t.SingularName, t.Icon, t.Color,
                count = db.CustomEntities.Count(e => e.CustomEntityTypeId == t.Id && e.IsActive)
            }).ToListAsync(ct);

        var totalWords = await chapters.SumAsync(c => (int?)c.WordCount, ct) ?? 0;
        var counts = new
        {
            maps = await maps.CountAsync(ct),
            places = await places.CountAsync(ct),
            characters = await characters.CountAsync(ct),
            groups = await factions.CountAsync(ct),
            customEntities = await customs.CountAsync(ct),
            customByType,
            events = await events.CountAsync(ct),
            stories = await stories.CountAsync(ct),
            chapters = await chapters.CountAsync(ct),
            relations = await relations.CountAsync(ct),
            words = totalWords
        };

        var since = DateOnly.FromDateTime(DateTime.UtcNow.Date.AddDays(-29));
        var writingTrend = await db.WritingLogs.AsNoTracking()
            .Where(l => l.WorldId == worldId && l.Date >= since)
            .OrderBy(l => l.Date)
            .Select(l => new { date = l.Date, l.WordsAdded, l.TotalWordCount })
            .ToListAsync(ct);

        var statusRows = await chapters.GroupBy(c => c.Status)
            .Select(g => new { status = g.Key, count = g.Count() }).ToListAsync(ct);
        var chapterStatuses = new[] { "outline", "draft", "revised", "final" }
            .Select(status => new { status, count = statusRows.FirstOrDefault(r => r.status == status)?.count ?? 0 });

        var placeIds = await places.Select(p => p.Id).ToListAsync(ct);
        var characterIds = await characters.Select(c => c.Id).ToListAsync(ct);
        var factionIds = await factions.Select(f => f.Id).ToListAsync(ct);
        var customRows = await customs.Select(e => new { e.Id, e.Name, e.Summary, e.ContentJson, e.AvatarUrl,
            e.CustomEntityTypeId, typeName = e.CustomEntityType!.Name }).ToListAsync(ct);

        var linkedPlaceIds = await db.PlaceMapLinks.AsNoTracking()
            .Where(l => placeIds.Contains(l.PlaceId)).Select(l => l.PlaceId).Distinct().ToListAsync(ct);

        var relationKeys = await relations
            .Select(r => new { r.SourceType, r.SourceId, r.TargetType, r.TargetId }).ToListAsync(ct);
        var mentionKeys = await mentions
            .Select(m => new { m.SourceType, m.SourceId, m.TargetType, m.TargetId }).ToListAsync(ct);

        bool HasLink(WorldEntityType type, Guid id) =>
            relationKeys.Any(r => r.SourceType == type && r.SourceId == id || r.TargetType == type && r.TargetId == id) ||
            mentionKeys.Any(m => m.SourceType == type && m.SourceId == id || m.TargetType == type && m.TargetId == id);

        var placeSummaries = await places.Select(p => new { p.Id, p.Name, p.Summary, p.ContentJson, p.AvatarUrl }).ToListAsync(ct);
        var characterSummaries = await characters.Select(c => new { c.Id, c.Name, c.Summary, c.ContentJson, c.AvatarUrl }).ToListAsync(ct);
        var factionSummaries = await factions.Select(f => new { f.Id, f.Name, f.Summary, f.ContentJson, f.AvatarUrl }).ToListAsync(ct);

        var orphanEntities = placeSummaries.Where(p => !HasLink(WorldEntityType.Place, p.Id))
            .Select(p => HealthItem(p.Id, WorldEntityType.Place, p.Name, p.AvatarUrl, "places", null))
            .Concat(characterSummaries.Where(c => !HasLink(WorldEntityType.Character, c.Id))
                .Select(c => HealthItem(c.Id, WorldEntityType.Character, c.Name, c.AvatarUrl, "characters", null)))
            .Concat(factionSummaries.Where(f => !HasLink(WorldEntityType.Group, f.Id))
                .Select(f => HealthItem(f.Id, WorldEntityType.Group, f.Name, f.AvatarUrl, "factions", null)))
            .Concat(customRows.Where(e => !HasLink(WorldEntityType.CustomEntity, e.Id))
                .Select(e => HealthItem(e.Id, WorldEntityType.CustomEntity, e.Name, e.AvatarUrl, "customs", e.CustomEntityTypeId)))
            .Take(40).ToList();

        static bool EmptyLore(string? summary, string? content) =>
            string.IsNullOrWhiteSpace(summary) && string.IsNullOrWhiteSpace(content);

        var emptyLore = placeSummaries.Where(p => EmptyLore(p.Summary, p.ContentJson))
            .Select(p => HealthItem(p.Id, WorldEntityType.Place, p.Name, p.AvatarUrl, "places", null))
            .Concat(characterSummaries.Where(c => EmptyLore(c.Summary, c.ContentJson))
                .Select(c => HealthItem(c.Id, WorldEntityType.Character, c.Name, c.AvatarUrl, "characters", null)))
            .Concat(factionSummaries.Where(f => EmptyLore(f.Summary, f.ContentJson))
                .Select(f => HealthItem(f.Id, WorldEntityType.Group, f.Name, f.AvatarUrl, "factions", null)))
            .Concat(customRows.Where(e => EmptyLore(e.Summary, e.ContentJson))
                .Select(e => HealthItem(e.Id, WorldEntityType.CustomEntity, e.Name, e.AvatarUrl, "customs", e.CustomEntityTypeId)))
            .Take(40).ToList();

        var unpinnedPlaces = placeSummaries.Where(p => !linkedPlaceIds.Contains(p.Id))
            .Select(p => HealthItem(p.Id, WorldEntityType.Place, p.Name, p.AvatarUrl, "places", null))
            .Take(40).ToList();

        var worldName = await OwnedWorlds(db, user.UserId()).AsNoTracking()
            .Where(w => w.Id == worldId).Select(w => w.Name).SingleAsync(ct);

        return Results.Ok(new
        {
            name = worldName,
            counts,
            writingTrend = new { days = writingTrend, chapterStatuses },
            healthIssues = new { orphanEntities, emptyLore, unpinnedPlaces }
        });
    }

    private static void Apply(CustomEntity entity, EntityWrite input)
    {
        entity.Name = input.Name!.Trim();
        if (input.Subtitle is not null) entity.Subtitle = string.IsNullOrWhiteSpace(input.Subtitle) ? null : input.Subtitle.Trim();
        if (input.CustomEntityTypeId is { } typeId) entity.CustomEntityTypeId = typeId;
    }

    private static bool ValidType(TypeWrite input, out string? schema)
    {
        schema = null;
        if (input.Name?.Trim().Length is not (> 0 and <= 100) ||
            input.SingularName?.Trim().Length is not (> 0 and <= 100) ||
            input.Icon?.Trim().Length is > 64 || input.Color?.Trim().Length is > 32)
            return false;
        if (input.AttributeSchemaJson is not { } value) return true;
        if (value.ValueKind != JsonValueKind.Array || value.GetArrayLength() > 30 || value.GetRawText().Length > 40_000)
            return false;
        foreach (var item in value.EnumerateArray())
        {
            if (item.ValueKind != JsonValueKind.Object) return false;
            if (item.TryGetProperty("key", out var key) is false || key.ValueKind != JsonValueKind.String ||
                key.GetString() is not { Length: > 0 and <= 100 })
                return false;
            if (item.TryGetProperty("placeholder", out var placeholder) &&
                (placeholder.ValueKind is not (JsonValueKind.String or JsonValueKind.Null) ||
                 placeholder.ValueKind == JsonValueKind.String && placeholder.GetString() is { Length: > 200 }))
                return false;
        }
        schema = value.GetRawText();
        return true;
    }

    private static bool ValidEntity(EntityWrite input) =>
        input.Name?.Trim().Length is > 0 and <= 200 &&
        input.Subtitle?.Trim().Length is not > 200 &&
        input.Summary?.Trim().Length is not > 500 &&
        input.CustomEntityTypeId is { } typeId && typeId != Guid.Empty;

    private static object HealthItem(Guid id, WorldEntityType type, string name, string? avatarUrl, string tab,
        Guid? parentId) => new { id, type, name, avatarUrl, tab, parentId };

    private static IResult InvalidType() => Results.BadRequest(new { message = "نام، آیکون یا قالب ویژگی‌ها نامعتبر است." });
    private static IResult InvalidEntity() => Results.BadRequest(new { message = "نام یا نوع موجودیت سفارشی نامعتبر است." });
}
