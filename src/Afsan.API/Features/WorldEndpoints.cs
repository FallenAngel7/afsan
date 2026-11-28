using System.Data;
using System.Security.Claims;
using System.Text.Json;
using System.Text.Json.Nodes;
using Afsan.Domain.Entities;
using Afsan.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Afsan.API.Features;

public static class WorldEndpoints
{
    public sealed record WorldWrite(string? Name, string? Version, string? DefaultArtStyle = null);
    public sealed record WorldArchive(bool? IsArchived, string? Version);
    public sealed record Assignment(Guid? WorldId, string? Version);
    public sealed record Feature(Guid MapId, string? Kind, string? Id);
    public sealed record Marker(Guid MapId, Guid Id, double X, double Y, string? Version);
    public sealed record PlaceWrite(string? Name, string[]? Aliases, string? Kind, string? Notes,
        string? Version, Feature? Feature, string? Summary, JsonElement? ContentJson, JsonElement? AttributesJson);

    public static void MapWorlds(this WebApplication app)
    {
        var api = app.MapGroup("/api").RequireAuthorization();
        var worlds = api.MapGroup("/worlds");
        worlds.MapGet("", ListWorlds);
        worlds.MapPost("", CreateWorld);
        worlds.MapPut("/{worldId:guid}", RenameWorld);
        worlds.MapPut("/{worldId:guid}/archive", ArchiveWorld);
        worlds.MapDelete("/{worldId:guid}", DeleteWorld);
        worlds.MapGet("/{worldId:guid}/dashboard", GetDashboard);
        worlds.MapGet("/{worldId:guid}/places", ListPlaces);
        worlds.MapPost("/{worldId:guid}/places", CreatePlace);
        worlds.MapGet("/{worldId:guid}/places/{placeId:guid}", GetPlace);
        worlds.MapPut("/{worldId:guid}/places/{placeId:guid}", UpdatePlace);
        worlds.MapDelete("/{worldId:guid}/places/{placeId:guid}", DeletePlace);
        worlds.MapPost("/{worldId:guid}/places/{placeId:guid}/links", LinkPlace);
        worlds.MapPost("/{worldId:guid}/places/{placeId:guid}/markers", PlaceMarker);
        worlds.MapDelete("/{worldId:guid}/places/{placeId:guid}/links/{linkId:guid}", UnlinkPlace);
        api.MapPut("/maps/{mapId:guid}/world", AssignMap);
        api.MapGet("/maps/{mapId:guid}/place-links", MapLinks);
    }

    private static async Task<IResult> ListWorlds(ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct)
    {
        var uid = user.UserId();
        var worldsWithContent = WorldsWithContent(db);
        var rows = await OwnedWorlds(db, uid).AsNoTracking().OrderBy(w => w.Name).ThenBy(w => w.Id)
            .Select(w => new
            {
                w.Id, w.Name, w.Version, w.DefaultArtStyle, w.IsArchived,
                CanDelete = !worldsWithContent.Contains(w.Id),
                maps = db.Maps.Count(m => m.WorldId == w.Id && m.UserId == uid && !m.IsTemplate),
                places = db.Places.Count(p => p.WorldId == w.Id),
                characters = db.Characters.Count(c => c.WorldId == w.Id),
                factions = db.Factions.Count(f => f.WorldId == w.Id)
            }).ToListAsync(ct);
        return Results.Ok(rows.Select(w => new
        {
            w.Id, w.Name, w.DefaultArtStyle, w.IsArchived, w.CanDelete, version = Version(w.Version), counts = new { w.maps, w.places, w.characters, w.factions }
        }));
    }

    private static async Task<IResult> GetDashboard(Guid worldId, ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct)
    {
        var uid = user.UserId();
        var maps = OwnedMaps(db, uid).AsNoTracking().Where(m => m.WorldId == worldId);
        var places = db.Places.AsNoTracking().Where(p => p.WorldId == worldId);
        var characters = db.Characters.AsNoTracking().Where(c => c.WorldId == worldId);
        var factions = db.Factions.AsNoTracking().Where(f => f.WorldId == worldId);
        var world = await OwnedWorlds(db, uid).AsNoTracking().Where(w => w.Id == worldId)
            .Select(w => new
            {
                w.Id, w.Name,
                counts = new { maps = maps.Count(), places = places.Count(), characters = characters.Count(), factions = factions.Count() },
                connections = new
                {
                    mappedPlaces = places.Count(p => db.PlaceMapLinks.Any(l => l.PlaceId == p.Id && maps.Any(m => m.Id == l.MapId))),
                    charactersWithHome = characters.Count(c => c.HomePlaceId != null),
                    factionsWithBase = factions.Count(f => f.BasePlaceId != null),
                    memberships = db.FactionMemberships.Count(m => m.Character.WorldId == worldId && m.Faction.WorldId == worldId),
                    relations = db.EntityRelations.Count(relation => relation.WorldId == worldId && relation.IsActive)
                }
            }).SingleOrDefaultAsync(ct);
        if (world is null) return Results.NotFound();

        const int previewSize = 6;
        var mapList = await maps.OrderByDescending(m => m.UpdatedAt).ThenBy(m => m.Id).Take(previewSize)
            .Select(m => new { m.Id, name = m.Title, m.UpdatedAt }).ToListAsync(ct);
        var placeList = await places.OrderBy(p => p.Name).ThenBy(p => p.Id).Take(previewSize)
            .Select(p => new { p.Id, p.Name, p.Kind }).ToListAsync(ct);
        var characterList = await characters.OrderBy(c => c.Name).ThenBy(c => c.Id).Take(previewSize)
            .Select(c => new { c.Id, c.Name, c.Summary, c.Subtitle, c.AvatarUrl }).ToListAsync(ct);
        var factionList = await factions.OrderBy(f => f.Name).ThenBy(f => f.Id).Take(previewSize)
            .Select(f => new { f.Id, f.Name, f.Summary, f.Subtitle, f.AvatarUrl }).ToListAsync(ct);
        return Results.Ok(new
        {
            world.Id, world.Name, world.counts, world.connections,
            maps = mapList, places = placeList, characters = characterList, factions = factionList
        });
    }

    private static async Task<IResult> CreateWorld(WorldWrite input, ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct)
    {
        if (!ValidName(input.Name)) return InvalidName();
        var style = ArtStyleOrNull(input.DefaultArtStyle, out var validStyle);
        if (!validStyle) return InvalidArtStyle();
        var world = new World { Id = Guid.NewGuid(), UserId = user.UserId(), Name = input.Name!.Trim(), DefaultArtStyle = style };
        db.Worlds.Add(world);
        await db.SaveChangesAsync(ct);
        return Results.Created($"/api/worlds/{world.Id}", new { world.Id, world.Name, world.DefaultArtStyle, world.IsArchived, CanDelete = true, version = Version(world.Version) });
    }

    private static async Task<IResult> RenameWorld(Guid worldId, WorldWrite input, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct)
    {
        var world = await OwnedWorlds(db, user.UserId()).SingleOrDefaultAsync(w => w.Id == worldId, ct);
        if (world is null) return Results.NotFound();
        if (input.Version != Version(world.Version)) return Stale();
        if (!ValidName(input.Name)) return InvalidName();
        // null = unchanged, "" = clear, otherwise must be a known art style id.
        if (input.DefaultArtStyle is not null)
        {
            var style = ArtStyleOrNull(input.DefaultArtStyle, out var validStyle);
            if (!validStyle) return InvalidArtStyle();
            world.DefaultArtStyle = style;
        }
        world.Name = input.Name!.Trim();
        return await TrySave(db, ct) ? Results.Ok(WorldSummary(world)) : Stale();
    }

    private static async Task<IResult> ArchiveWorld(Guid worldId, WorldArchive input, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct)
    {
        var world = await OwnedWorlds(db, user.UserId()).SingleOrDefaultAsync(w => w.Id == worldId, ct);
        if (world is null) return Results.NotFound();
        if (input.Version != Version(world.Version)) return Stale();
        if (input.IsArchived is not bool archived)
            return Results.BadRequest(new { message = "وضعیت بایگانی جهان را مشخص کنید." });

        world.IsArchived = archived;
        return await TrySave(db, ct) ? Results.Ok(WorldSummary(world)) : Stale();
    }

    private static async Task<IResult> DeleteWorld(Guid worldId, HttpRequest request, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct)
    {
        var world = await OwnedWorlds(db, user.UserId()).SingleOrDefaultAsync(w => w.Id == worldId, ct);
        if (world is null) return Results.NotFound();
        if (request.Headers.IfMatch.ToString() != Version(world.Version)) return Stale();
        if (await WorldsWithContent(db).ContainsAsync(worldId, ct)) return WorldNotEmpty();

        db.Worlds.Remove(world);
        try
        {
            return await TrySave(db, ct) ? Results.NoContent() : Stale();
        }
        catch (DbUpdateException error) when (error.InnerException is Microsoft.Data.SqlClient.SqlException { Number: 547 })
        {
            // Restrictive foreign keys also protect against content added after the emptiness check.
            return WorldNotEmpty();
        }
    }

    private static IResult WorldNotEmpty() =>
        Results.Conflict(new { message = "فقط جهان خالی را می‌توان حذف کرد. این جهان هنوز داده‌های وابسته دارد." });

    // Include inactive records and settings: a world can be removed only when it has no dependents.
    private static IQueryable<Guid> WorldsWithContent(AfsanDbContext db) =>
        db.Maps.Where(map => map.WorldId != null).Select(map => map.WorldId!.Value)
            .Concat(db.CharacterAvatars.Select(item => item.WorldId))
            .Concat(db.Places.Select(item => item.WorldId))
            .Concat(db.Characters.Select(item => item.WorldId))
            .Concat(db.Factions.Select(item => item.WorldId))
            .Concat(db.EntityRelations.Select(item => item.WorldId))
            .Concat(db.EntityMentions.Select(item => item.WorldId))
            .Concat(db.LoreBoards.Select(item => item.WorldId))
            .Concat(db.CustomEntityTypes.Select(item => item.WorldId))
            .Concat(db.CustomEntities.Select(item => item.WorldId))
            .Concat(db.WritingLogs.Select(item => item.WorldId))
            .Concat(db.WritingSprintSessions.Select(item => item.WorldId))
            .Concat(db.WorldCalendars.Select(item => item.WorldId))
            .Concat(db.WorldShareLinks.Select(item => item.WorldId))
            .Concat(db.WorldEvents.Select(item => item.WorldId))
            .Concat(db.Stories.Select(item => item.WorldId))
            .Concat(db.Chapters.Select(item => item.WorldId))
            .Concat(db.ChapterImages.Select(item => item.WorldId))
            .Concat(db.ChapterSummaries.Select(item => item.WorldId))
            .Concat(db.ChapterCharacterArcs.Select(item => item.WorldId))
            .Concat(db.AiChatThreads.Select(item => item.WorldId))
            .Concat(db.ContinuityIssues.Select(item => item.WorldId))
            .Concat(db.WorldMusicTracks.Select(item => item.WorldId))
            .Concat(db.MapRoutes.Select(item => item.WorldId))
            .Concat(db.MapStoryPins.Select(item => item.WorldId));

    private static Task<IResult> AssignMap(Guid mapId, Assignment input, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        var uid = user.UserId();
        var map = await OwnedMaps(db, uid).SingleOrDefaultAsync(m => m.Id == mapId, ct);
        if (map is null) return Results.NotFound();
        if (input.Version != Version(map.Version)) return Stale();
        if (map.WorldId == input.WorldId) return Results.Ok(MapEndpoints.Summary(map));
        if (input.WorldId is Guid worldId && !await OwnedWorlds(db, uid).AnyAsync(w => w.Id == worldId, ct))
            return Results.NotFound();
        if (await db.PlaceMapLinks.AnyAsync(link => link.MapId == mapId, ct))
            return Results.Conflict(new { message = "پیش از جابه‌جایی نقشه، پیوندهای مکان‌های آن را بردارید." });
        if (map.WorldId is { } current && (await ConnectedLore.Relations(db, current, new(WorldEntityType.Map, mapId)).AnyAsync(ct) ||
            await ConnectedLore.Mentions(db, current, new(WorldEntityType.Map, mapId)).AnyAsync(ct)))
            return Results.Conflict(new { message = "پیش از جابه‌جایی نقشه، رابطه‌ها و ارجاع‌های آن را بردارید." });
        map.WorldId = input.WorldId;
        return await TrySave(db, ct) ? Results.Ok(MapEndpoints.Summary(map)) : Stale();
    }, ct);

    private static async Task<IResult> ListPlaces(Guid worldId, ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct)
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        var places = await db.Places.AsNoTracking().Where(p => p.WorldId == worldId).OrderBy(p => p.Name)
            .ThenBy(p => p.Id).Select(p => new { p.Id, p.Name, p.Aliases, p.Kind, p.Summary, p.AvatarUrl }).ToListAsync(ct);
        return Results.Ok(places);
    }

    private static Task<IResult> CreatePlace(Guid worldId, PlaceWrite input, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        var uid = user.UserId();
        if (!await OwnsWorld(db, uid, worldId, ct)) return Results.NotFound();
        if (!ValidPlace(input)) return InvalidPlace();
        var place = new Place { Id = Guid.NewGuid(), WorldId = worldId };
        Apply(place, input);
        if (!await ConnectedLore.Apply(db, worldId, new(WorldEntityType.Place, place.Id), place,
            input.Summary, input.ContentJson, input.AttributesJson, ct)) return ConnectedLore.Invalid();
        if (input.Feature is { } feature && await AddLink(db, uid, place, feature, ct) is { } error)
            return error;
        db.Places.Add(place);
        await db.SaveChangesAsync(ct);
        return Results.Created($"/api/worlds/{worldId}/places/{place.Id}", new { place.Id });
    }, ct);

    private static async Task<IResult> GetPlace(Guid worldId, Guid placeId, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct)
    {
        var place = await OwnedPlaces(db, user.UserId(), worldId).AsNoTracking().SingleOrDefaultAsync(p => p.Id == placeId, ct);
        if (place is null) return Results.NotFound();
        var connections = await ConnectedLore.ReadLinks(db, worldId, new(WorldEntityType.Place, placeId), ct);
        var links = await db.PlaceMapLinks.AsNoTracking().Where(l => l.PlaceId == placeId)
            .Select(l => new { l.Id, l.MapId, l.FeatureKind, l.FeatureId, l.Map.Title }).ToListAsync(ct);
        var mapIds = links.Select(l => l.MapId).Distinct().ToArray();
        var scenes = await OwnedMaps(db, user.UserId()).AsNoTracking().Where(m => m.WorldId == worldId && mapIds.Contains(m.Id))
            .Select(m => new { m.Id, m.MapJson }).ToDictionaryAsync(m => m.Id, m => m.MapJson, ct);
        var mapLinks = links.Select(l => new
        {
            l.Id, l.MapId, mapTitle = l.Title, kind = l.FeatureKind, featureId = l.FeatureId,
            available = scenes.TryGetValue(l.MapId, out var scene) && HasFeature(scene, l.FeatureKind, l.FeatureId)
        });
        var characters = await db.Characters.AsNoTracking().Where(c => c.WorldId == worldId && c.HomePlaceId == placeId)
            .OrderBy(c => c.Name).ThenBy(c => c.Id).Select(c => new { c.Id, c.Name }).ToListAsync(ct);
        var factions = await db.Factions.AsNoTracking().Where(f => f.WorldId == worldId && f.BasePlaceId == placeId)
            .OrderBy(f => f.Name).ThenBy(f => f.Id).Select(f => new { f.Id, f.Name }).ToListAsync(ct);
        var appearances = await ConnectedLore.Appearances(db, worldId, new(WorldEntityType.Place, placeId), ct);
        return Results.Ok(new
        {
            place.Id, place.Name, place.Aliases, place.Kind, place.Notes, version = Version(place.Version),
            links = mapLinks, characters, factions, place.Summary, place.AvatarUrl,
            contentJson = ConnectedLore.ReadJson(place.ContentJson), attributesJson = ConnectedLore.ReadJson(place.AttributesJson),
            connections.Relations, connections.MentionedIn, appearances
        });
    }

    private static Task<IResult> UpdatePlace(Guid worldId, Guid placeId, PlaceWrite input, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        var place = await OwnedPlaces(db, user.UserId(), worldId).SingleOrDefaultAsync(p => p.Id == placeId, ct);
        if (place is null) return Results.NotFound();
        if (input.Version != Version(place.Version)) return Stale();
        if (!ValidPlace(input) || input.Feature is not null) return InvalidPlace();
        Apply(place, input);
        if (!await ConnectedLore.Apply(db, worldId, new(WorldEntityType.Place, placeId), place,
            input.Summary, input.ContentJson, input.AttributesJson, ct)) return ConnectedLore.Invalid();
        return await TrySave(db, ct) ? Results.Ok(new { version = Version(place.Version) }) : Stale();
    }, ct);

    private static Task<IResult> DeletePlace(Guid worldId, Guid placeId, HttpContext context,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        var place = await OwnedPlaces(db, context.User.UserId(), worldId).SingleOrDefaultAsync(p => p.Id == placeId, ct);
        if (place is null) return Results.NotFound();
        if (context.Request.Headers.IfMatch.ToString() != Version(place.Version)) return Stale();
        await ConnectedLore.RemoveConnections(db, worldId, new(WorldEntityType.Place, placeId), ct);
        db.Places.Remove(place);
        return await TrySave(db, ct) ? Results.NoContent() : Stale();
    }, ct);

    private static Task<IResult> LinkPlace(Guid worldId, Guid placeId, Feature feature, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        var uid = user.UserId();
        var place = await OwnedPlaces(db, uid, worldId).SingleOrDefaultAsync(p => p.Id == placeId, ct);
        if (place is null) return Results.NotFound();
        if (await AddLink(db, uid, place, feature, ct) is { } result) return result;
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }, ct);

    private static async Task<IResult> UnlinkPlace(Guid worldId, Guid placeId, Guid linkId, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct)
    {
        var places = OwnedPlaces(db, user.UserId(), worldId);
        var removed = await db.PlaceMapLinks.Where(l => l.Id == linkId && l.PlaceId == placeId &&
            places.Any(p => p.Id == l.PlaceId)).ExecuteDeleteAsync(ct);
        return removed == 0 ? Results.NotFound() : Results.NoContent();
    }

    private static Task<IResult> PlaceMarker(Guid worldId, Guid placeId, Marker input, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        if (input.Id == Guid.Empty || !double.IsFinite(input.X) || !double.IsFinite(input.Y))
            return Results.BadRequest(new { message = "مختصات نشان نامعتبر است." });
        var uid = user.UserId();
        var place = await OwnedPlaces(db, uid, worldId).AsNoTracking().SingleOrDefaultAsync(p => p.Id == placeId, ct);
        var map = await OwnedMaps(db, uid).SingleOrDefaultAsync(m => m.Id == input.MapId && m.WorldId == worldId, ct);
        if (place is null || map is null) return Results.NotFound();

        var featureId = input.Id.ToString();
        var existing = await db.PlaceMapLinks.AsNoTracking().SingleOrDefaultAsync(l =>
            l.MapId == map.Id && l.FeatureKind == "labels" && l.FeatureId == featureId, ct);
        if (existing is not null)
            return existing.PlaceId == place.Id && HasFeature(map.MapJson, "labels", featureId)
                ? Results.Ok(MapWithScene(map)) : Stale();
        if (input.Version != Version(map.Version)) return Stale();
        if (input.X < 0 || input.Y < 0 || input.X > map.Width || input.Y > map.Height)
            return Results.BadRequest(new { message = "نشان باید داخل نقشه باشد." });
        if (HasFeature(map.MapJson, "labels", featureId)) return Stale();

        var scene = JsonNode.Parse(map.MapJson)!.AsObject();
        var layers = scene["layers"]!.AsArray();
        if (!layers.OfType<JsonObject>().Any(layer => layer["id"] is JsonValue id && id.TryGetValue<string>(out var name)
            && name == "labels" && layer["visible"] is JsonValue visible && visible.TryGetValue<bool>(out var show) && show
            && layer["locked"] is JsonValue locked && locked.TryGetValue<bool>(out var isLocked) && !isLocked))
            return Results.Conflict(new { message = "برای افزودن نشان، لایهٔ نوشته‌ها را نمایش دهید و قفل آن را باز کنید." });

        scene["labels"]!.AsArray().Add(JsonSerializer.SerializeToNode(new
        {
            id = featureId, text = place.Name, x = input.X, y = input.Y, fontSize = 28, fontFamily = "Lalezar",
            direction = "rtl", curved = false, fill = "#f5edce", halo = "#374c45"
        }));
        var mapJson = scene.ToJsonString(new JsonSerializerOptions { Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping });
        if (mapJson.Length > 4_000_000) return Results.BadRequest(new { message = "حجم نقشه از حد مجاز بیشتر است." });
        db.PlaceMapLinks.Add(new PlaceMapLink
        {
            Id = Guid.NewGuid(), PlaceId = place.Id, MapId = map.Id, FeatureKind = "labels", FeatureId = featureId
        });
        map.MapJson = mapJson;
        map.UpdatedAt = DateTimeOffset.UtcNow;
        return await TrySave(db, ct) ? Results.Ok(MapWithScene(map)) : Stale();
    }, ct);

    private static async Task<IResult> MapLinks(Guid mapId, ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct)
    {
        if (!await OwnedMaps(db, user.UserId()).AnyAsync(m => m.Id == mapId, ct)) return Results.NotFound();
        return Results.Ok(await db.PlaceMapLinks.AsNoTracking().Where(l => l.MapId == mapId)
            .Select(l => new { l.Id, l.PlaceId, kind = l.FeatureKind, featureId = l.FeatureId })
            .ToListAsync(ct));
    }

    private static async Task<IResult?> AddLink(AfsanDbContext db, Guid uid, Place place, Feature feature, CancellationToken ct)
    {
        if (feature.Kind is not ("labels" or "stamps" or "regions") ||
            string.IsNullOrWhiteSpace(feature.Id) || feature.Id.Length > 240)
            return Results.BadRequest(new { message = "عنصر نقشه نامعتبر است." });
        var map = await OwnedMaps(db, uid).AsNoTracking().SingleOrDefaultAsync(m => m.Id == feature.MapId, ct);
        if (map is null) return Results.NotFound();
        if (map.WorldId != place.WorldId)
            return Results.Conflict(new { message = "نقشه و مکان باید در یک جهان باشند." });
        if (!HasFeature(map.MapJson, feature.Kind, feature.Id))
            return Results.Conflict(new { message = "ابتدا نقشه و عنصر انتخاب‌شده را ذخیره کنید." });
        var existing = await db.PlaceMapLinks.AsNoTracking().SingleOrDefaultAsync(l =>
            l.MapId == map.Id && l.FeatureKind == feature.Kind && l.FeatureId == feature.Id, ct);
        if (existing is not null)
            return existing.PlaceId == place.Id ? Results.NoContent()
                : Results.Conflict(new { message = "این عنصر به مکان دیگری پیوند دارد." });
        db.PlaceMapLinks.Add(new PlaceMapLink
        {
            Id = Guid.NewGuid(), PlaceId = place.Id, MapId = map.Id, FeatureKind = feature.Kind, FeatureId = feature.Id
        });
        return null;
    }

    private static bool HasFeature(string scene, string kind, string id)
    {
        using var document = JsonDocument.Parse(scene);
        return document.RootElement.TryGetProperty(kind, out var features) && features.ValueKind == JsonValueKind.Array &&
            features.EnumerateArray().Any(f => f.ValueKind == JsonValueKind.Object &&
                f.TryGetProperty("id", out var key) && key.ValueKind == JsonValueKind.String && key.ValueEquals(id));
    }

    internal static async Task<IResult> InTransaction(AfsanDbContext db, Func<Task<IResult>> operation, CancellationToken ct)
    {
        return await db.Database.CreateExecutionStrategy().ExecuteAsync(async () =>
        {
            db.ChangeTracker.Clear();
            await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
            var result = await operation();
            if (result is IStatusCodeHttpResult { StatusCode: >= 200 and < 300 }) await transaction.CommitAsync(ct);
            return result;
        });
    }

    internal static async Task<bool> TrySave(AfsanDbContext db, CancellationToken ct)
    {
        try { await db.SaveChangesAsync(ct); return true; }
        catch (DbUpdateConcurrencyException) { return false; }
    }

    internal static IQueryable<World> OwnedWorlds(AfsanDbContext db, Guid uid) => db.Worlds.Where(w => w.UserId == uid);
    private static IQueryable<Map> OwnedMaps(AfsanDbContext db, Guid uid) => db.Maps.Where(m => m.UserId == uid && !m.IsTemplate);
    private static IQueryable<Place> OwnedPlaces(AfsanDbContext db, Guid uid, Guid worldId) =>
        db.Places.Where(p => p.WorldId == worldId && OwnedWorlds(db, uid).Any(w => w.Id == p.WorldId));
    internal static Task<bool> OwnsWorld(AfsanDbContext db, Guid uid, Guid worldId, CancellationToken ct) =>
        OwnedWorlds(db, uid).AnyAsync(w => w.Id == worldId, ct);
    internal static string Version(byte[] value) => Convert.ToBase64String(value);
    private static object WorldSummary(World w) =>
        new { w.Id, w.Name, w.DefaultArtStyle, w.IsArchived, version = Version(w.Version) };
    private static string? ArtStyleOrNull(string? value, out bool valid)
    {
        var trimmed = value?.Trim();
        valid = string.IsNullOrEmpty(trimmed) || ChapterImageEndpoints.ArtStyles.Contains(trimmed);
        return string.IsNullOrEmpty(trimmed) ? null : trimmed;
    }
    private static IResult InvalidArtStyle() => Results.BadRequest(new { message = "سبک تصویر نامعتبر است." });
    private static object MapWithScene(Map map) =>
        new { map.Id, map.WorldId, map.Title, map.Width, map.Height, map.UpdatedAt, map.MapJson, version = Version(map.Version) };
    internal static bool ValidName(string? name) => !string.IsNullOrWhiteSpace(name) && name.Trim().Length <= 160;
    private static bool ValidPlace(PlaceWrite input) => ValidName(input.Name) &&
        input.Kind is ("settlement" or "region" or "landmark" or "other") &&
        input.Notes is not { Length: > 16000 } &&
        (input.Aliases is null || input.Aliases.Length <= 20 && input.Aliases.All(ValidName));
    private static void Apply(Place place, PlaceWrite input)
    {
        place.Name = input.Name!.Trim();
        place.Kind = input.Kind!;
        place.Aliases = (input.Aliases ?? []).Select(a => a.Trim()).Distinct(StringComparer.Ordinal).ToArray();
        if (input.Notes is not null) place.Notes = input.Notes;
    }

    private static IResult InvalidName() => Results.BadRequest(new { message = "نام باید بین ۱ تا ۱۶۰ نویسه باشد." });
    private static IResult InvalidPlace() => Results.BadRequest(new { message = "نام، نام‌های دیگر، نوع یا یادداشت مکان نامعتبر است." });
    internal static IResult Stale() => Results.Conflict(new { message = "نسخه تغییر کرده است. دوباره باز کنید و تغییرات را بررسی کنید." });
}
