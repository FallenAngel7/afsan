using System.Security.Claims;
using System.Text.Json;
using Afsan.Application.Lore;
using Afsan.Domain.Entities;
using Afsan.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using static Afsan.API.Features.WorldEndpoints;

namespace Afsan.API.Features;

public static class MapStoryEndpoints
{
    public sealed record RoutePointWrite(double X, double Y, Guid? PlaceId, string? Label, double? SortOrder);
    public sealed record RouteWrite(string? Title, WorldEntityType? EntityType, Guid? EntityId, Guid? StoryId,
        string? Color, string? StrokeStyle, double? StartSortOrder, double? EndSortOrder,
        RoutePointWrite?[]? Points, string? Notes);
    public sealed record PinWrite(WorldEntityType PinType, Guid TargetId, double X, double Y, string? Color);

    private static readonly HashSet<string> StrokeStyles = ["solid", "dashed", "dotted"];

    public static void MapStoryOverlay(this WebApplication app)
    {
        var maps = app.MapGroup("/api/worlds/{worldId:guid}/maps/{mapId:guid}").RequireAuthorization();
        maps.MapGet("/story-overlay", GetOverlay);

        var routes = maps.MapGroup("/routes");
        routes.MapPost("", CreateRoute);
        routes.MapPut("/{routeId:guid}", UpdateRoute);
        routes.MapDelete("/{routeId:guid}", DeactivateRoute);

        var pins = maps.MapGroup("/story-pins");
        pins.MapPost("", CreatePin);
        pins.MapPut("/{pinId:guid}", UpdatePin);
        pins.MapDelete("/{pinId:guid}", DeactivatePin);
    }

    private static async Task<IResult> GetOverlay(Guid worldId, Guid mapId, ClaimsPrincipal user, AfsanDbContext db,
        CancellationToken ct)
    {
        var map = await OwnedWorldMap(db, user.UserId(), worldId, mapId).AsNoTracking().SingleOrDefaultAsync(ct);
        if (map is null) return Results.NotFound();

        var links = await db.PlaceMapLinks.AsNoTracking().Where(l => l.MapId == mapId).ToListAsync(ct);
        var placeIds = links.Select(l => l.PlaceId).Distinct().ToArray();
        var places = await db.Places.AsNoTracking().Where(p => p.WorldId == worldId && placeIds.Contains(p.Id))
            .ToDictionaryAsync(p => p.Id, ct);
        var positions = FeaturePositions(map.MapJson, links);

        var residents = await db.Characters.AsNoTracking()
            .Where(c => c.WorldId == worldId && c.HomePlaceId != null && placeIds.Contains(c.HomePlaceId.Value))
            .OrderBy(c => c.Name).ThenBy(c => c.Id)
            .Select(c => new { c.Id, c.Name, c.AvatarUrl, PlaceId = c.HomePlaceId!.Value })
            .ToListAsync(ct);
        var eventCounts = await db.WorldEvents.AsNoTracking()
            .Where(e => e.WorldId == worldId && e.IsActive && e.PlaceId != null && placeIds.Contains(e.PlaceId.Value))
            .GroupBy(e => e.PlaceId!.Value)
            .Select(g => new { PlaceId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(g => g.PlaceId, g => g.Count, ct);
        var chapterCounts = await db.Chapters.AsNoTracking()
            .Where(c => c.WorldId == worldId && c.IsActive && c.Story!.IsActive && c.PlaceId != null &&
                placeIds.Contains(c.PlaceId.Value))
            .GroupBy(c => c.PlaceId!.Value)
            .Select(g => new { PlaceId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(g => g.PlaceId, g => g.Count, ct);

        var placePayload = placeIds.Where(places.ContainsKey).Select(id =>
        {
            var place = places[id];
            var hasPoint = positions.TryGetValue(id, out var point);
            var chars = residents.Where(c => c.PlaceId == id).Take(5)
                .Select(c => new { c.Id, c.Name, c.AvatarUrl }).ToArray();
            eventCounts.TryGetValue(id, out var events);
            chapterCounts.TryGetValue(id, out var chapters);
            return new
            {
                place.Id, place.Name, place.Summary, place.AvatarUrl,
                x = hasPoint ? (double?)point.X : null,
                y = hasPoint ? (double?)point.Y : null,
                characters = chars,
                eventCount = events,
                chapterCount = chapters
            };
        }).Where(p => p.x is not null && p.y is not null).ToList();

        var routes = await db.MapRoutes.AsNoTracking()
            .Where(r => r.MapId == mapId && r.WorldId == worldId && r.IsActive).OrderBy(r => r.Title).ThenBy(r => r.Id)
            .ToListAsync(ct);
        var routeKeys = routes
            .Where(r => r.EntityType is WorldEntityType.Character or WorldEntityType.Group && r.EntityId is not null)
            .Select(r => new EntityKey(r.EntityType!.Value, r.EntityId!.Value));
        var routeEntities = await ConnectedLore.Resolve(db, worldId, routeKeys, ct);

        var routePayload = routes.Select(r =>
        {
            ConnectedLore.Entry? entity = null;
            if (r.EntityType is { } type && r.EntityId is { } entityId)
                routeEntities.TryGetValue(new(type, entityId), out entity);
            return new
            {
                r.Id, r.Title, r.EntityType, r.EntityId, r.StoryId, r.Color, r.StrokeStyle,
                r.StartSortOrder, r.EndSortOrder, r.Notes,
                points = ParsePoints(r.PointsJson),
                entityName = entity?.Name,
                entityAvatarUrl = entity?.AvatarUrl
            };
        }).ToList();

        var pins = await db.MapStoryPins.AsNoTracking()
            .Where(p => p.MapId == mapId && p.WorldId == worldId && p.IsActive).ToListAsync(ct);
        var eventPinIds = pins.Where(p => p.PinType == WorldEntityType.Event).Select(p => p.TargetId).ToArray();
        var chapterPinIds = pins.Where(p => p.PinType == WorldEntityType.Chapter).Select(p => p.TargetId).ToArray();
        var events = await db.WorldEvents.AsNoTracking()
            .Where(e => e.WorldId == worldId && e.IsActive && eventPinIds.Contains(e.Id))
            .ToDictionaryAsync(e => e.Id, ct);
        var chapters = await db.Chapters.AsNoTracking()
            .Where(c => c.WorldId == worldId && c.IsActive && chapterPinIds.Contains(c.Id))
            .Include(c => c.Story).Include(c => c.TimelineEvent)
            .ToDictionaryAsync(c => c.Id, ct);

        var pinRows = new List<(Guid Id, WorldEntityType PinType, Guid TargetId, double X, double Y, string? Color,
            string Title, string? Summary, string? Era, string? DateLabel, double SortOrder, string? Category,
            string? Status, Guid? StoryId)>();
        foreach (var p in pins)
        {
            if (p.PinType == WorldEntityType.Event && events.TryGetValue(p.TargetId, out var ev))
            {
                pinRows.Add((p.Id, p.PinType, p.TargetId, p.X, p.Y, p.Color ?? ev.Color, ev.Title, ev.Summary,
                    ev.Era, ev.DateLabel, ev.SortOrder, ev.Category, null, null));
                continue;
            }
            if (p.PinType == WorldEntityType.Chapter && chapters.TryGetValue(p.TargetId, out var ch) &&
                ch.Story?.IsActive == true)
            {
                pinRows.Add((p.Id, p.PinType, p.TargetId, p.X, p.Y, p.Color, ch.Title, ch.Summary,
                    ch.TimelineEvent?.Era, ch.TimelineEvent?.DateLabel,
                    ch.TimelineEvent?.SortOrder ?? ch.OrderIndex, null, ch.Status, ch.StoryId));
            }
        }

        var worldEvents = await db.WorldEvents.AsNoTracking()
            .Where(e => e.WorldId == worldId && e.IsActive)
            .Select(e => new { e.SortOrder, e.Era }).ToListAsync(ct);
        var stories = await db.Stories.AsNoTracking()
            .Where(s => s.WorldId == worldId && s.IsActive)
            .OrderBy(s => s.Title).ThenBy(s => s.Id)
            .Select(s => new { s.Id, s.Title }).ToListAsync(ct);
        var eras = worldEvents.Select(e => e.Era).Where(e => !string.IsNullOrWhiteSpace(e)).Distinct()
            .OrderBy(e => e).ToList();
        var sortValues = worldEvents.Select(e => e.SortOrder).Concat(pinRows.Select(p => p.SortOrder)).ToList();
        var minSort = sortValues.Count == 0 ? 0 : sortValues.Min();
        var maxSort = sortValues.Count == 0 ? 0 : sortValues.Max();

        return Results.Ok(new
        {
            places = placePayload,
            routes = routePayload,
            storyPins = pinRows.Select(p => new
            {
                p.Id, pinType = p.PinType, targetId = p.TargetId, p.X, p.Y, color = p.Color,
                title = p.Title, summary = p.Summary, era = p.Era, dateLabel = p.DateLabel,
                sortOrder = p.SortOrder, category = p.Category, status = p.Status, storyId = p.StoryId
            }),
            timelineMeta = new { minSortOrder = minSort, maxSortOrder = maxSort, eras, stories }
        });
    }


    private static Task<IResult> CreateRoute(Guid worldId, Guid mapId, RouteWrite input, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        if (await OwnedWorldMap(db, user.UserId(), worldId, mapId).SingleOrDefaultAsync(ct) is null)
            return Results.NotFound();
        if (!ValidRoute(input)) return InvalidRoute();
        if (!await CanUseRouteLinks(db, worldId, input, ct)) return InvalidLinks();

        var route = new MapRoute { Id = Guid.NewGuid(), WorldId = worldId, MapId = mapId };
        ApplyRoute(route, input);
        db.MapRoutes.Add(route);
        await db.SaveChangesAsync(ct);
        return Results.Created($"/api/worlds/{worldId}/maps/{mapId}/routes/{route.Id}", new { route.Id });
    }, ct);

    private static Task<IResult> UpdateRoute(Guid worldId, Guid mapId, Guid routeId, RouteWrite input,
        ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        if (await OwnedWorldMap(db, user.UserId(), worldId, mapId).SingleOrDefaultAsync(ct) is null)
            return Results.NotFound();
        var route = await ActiveRoutes(db, worldId, mapId).SingleOrDefaultAsync(r => r.Id == routeId, ct);
        if (route is null) return Results.NotFound();
        if (!ValidRoute(input)) return InvalidRoute();
        if (!await CanUseRouteLinks(db, worldId, input, ct)) return InvalidLinks();
        ApplyRoute(route, input);
        await db.SaveChangesAsync(ct);
        return Results.Ok(new { route.Id });
    }, ct);

    private static Task<IResult> DeactivateRoute(Guid worldId, Guid mapId, Guid routeId, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        if (await OwnedWorldMap(db, user.UserId(), worldId, mapId).SingleOrDefaultAsync(ct) is null)
            return Results.NotFound();
        var route = await ActiveRoutes(db, worldId, mapId).SingleOrDefaultAsync(r => r.Id == routeId, ct);
        if (route is null) return Results.NotFound();
        route.IsActive = false;
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }, ct);

    private static Task<IResult> CreatePin(Guid worldId, Guid mapId, PinWrite input, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        var map = await OwnedWorldMap(db, user.UserId(), worldId, mapId).SingleOrDefaultAsync(ct);
        if (map is null) return Results.NotFound();
        if (!ValidPin(input, map.Width, map.Height)) return InvalidPin();
        if (!await CanUsePinTarget(db, worldId, input.PinType, input.TargetId, ct)) return InvalidLinks();

        var pin = new MapStoryPin
        {
            Id = Guid.NewGuid(), WorldId = worldId, MapId = mapId, PinType = input.PinType,
            TargetId = input.TargetId, X = input.X, Y = input.Y,
            Color = string.IsNullOrWhiteSpace(input.Color) ? null : input.Color.Trim()
        };
        db.MapStoryPins.Add(pin);
        await db.SaveChangesAsync(ct);
        return Results.Created($"/api/worlds/{worldId}/maps/{mapId}/story-pins/{pin.Id}", new { pin.Id });
    }, ct);

    private static Task<IResult> UpdatePin(Guid worldId, Guid mapId, Guid pinId, PinWrite input, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        var map = await OwnedWorldMap(db, user.UserId(), worldId, mapId).SingleOrDefaultAsync(ct);
        if (map is null) return Results.NotFound();
        var pin = await ActivePins(db, worldId, mapId).SingleOrDefaultAsync(p => p.Id == pinId, ct);
        if (pin is null) return Results.NotFound();
        if (!ValidPin(input, map.Width, map.Height)) return InvalidPin();
        if (!await CanUsePinTarget(db, worldId, input.PinType, input.TargetId, ct)) return InvalidLinks();
        pin.PinType = input.PinType;
        pin.TargetId = input.TargetId;
        pin.X = input.X;
        pin.Y = input.Y;
        pin.Color = string.IsNullOrWhiteSpace(input.Color) ? null : input.Color.Trim();
        await db.SaveChangesAsync(ct);
        return Results.Ok(new { pin.Id });
    }, ct);

    private static Task<IResult> DeactivatePin(Guid worldId, Guid mapId, Guid pinId, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        if (await OwnedWorldMap(db, user.UserId(), worldId, mapId).SingleOrDefaultAsync(ct) is null)
            return Results.NotFound();
        var pin = await ActivePins(db, worldId, mapId).SingleOrDefaultAsync(p => p.Id == pinId, ct);
        if (pin is null) return Results.NotFound();
        pin.IsActive = false;
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }, ct);

    private static IQueryable<Map> OwnedWorldMap(AfsanDbContext db, Guid uid, Guid worldId, Guid mapId) =>
        db.Maps.Where(m => m.Id == mapId && m.WorldId == worldId && !m.IsTemplate &&
            OwnedWorlds(db, uid).Any(w => w.Id == worldId));

    private static IQueryable<MapRoute> ActiveRoutes(AfsanDbContext db, Guid worldId, Guid mapId) =>
        db.MapRoutes.Where(r => r.WorldId == worldId && r.MapId == mapId && r.IsActive);

    private static IQueryable<MapStoryPin> ActivePins(AfsanDbContext db, Guid worldId, Guid mapId) =>
        db.MapStoryPins.Where(p => p.WorldId == worldId && p.MapId == mapId && p.IsActive);

    private static void ApplyRoute(MapRoute route, RouteWrite input)
    {
        route.Title = input.Title!.Trim();
        route.EntityType = input.EntityType;
        route.EntityId = input.EntityId;
        route.StoryId = input.StoryId;
        route.Color = string.IsNullOrWhiteSpace(input.Color) ? "#eac183" : input.Color.Trim();
        route.StrokeStyle = string.IsNullOrWhiteSpace(input.StrokeStyle) ? "solid" : input.StrokeStyle.Trim();
        route.StartSortOrder = input.StartSortOrder;
        route.EndSortOrder = input.EndSortOrder;
        route.Notes = string.IsNullOrWhiteSpace(input.Notes) ? null : input.Notes.Trim();
        route.PointsJson = JsonSerializer.Serialize((input.Points ?? [])
            .Where(p => p is not null)
            .Select(p => new
            {
                x = p!.X, y = p.Y, placeId = p.PlaceId, label = string.IsNullOrWhiteSpace(p.Label) ? null : p.Label.Trim(),
                sortOrder = p.SortOrder
            }));
    }

    private static bool ValidRoute(RouteWrite input)
    {
        if (string.IsNullOrWhiteSpace(input.Title) || input.Title.Trim().Length > 200) return false;
        if (input.Color?.Trim().Length is > 32) return false;
        if (input.StrokeStyle is { Length: > 0 } style && !StrokeStyles.Contains(style.Trim())) return false;
        if (input.Notes?.Trim().Length is > 1000) return false;
        var points = (input.Points ?? []).Where(p => p is not null).ToArray();
        if (points.Length < 2 || points.Length > 200) return false;
        if (points.Any(p => !double.IsFinite(p!.X) || !double.IsFinite(p.Y) || p.Label?.Trim().Length is > 120))
            return false;
        var hasEntity = input.EntityType is not null || input.EntityId is not null;
        if (!hasEntity) return true;
        return input.EntityType is WorldEntityType.Character or WorldEntityType.Group &&
            input.EntityId is { } id && id != Guid.Empty;
    }


    private static bool ValidPin(PinWrite input, int width, int height) =>
        input.PinType is WorldEntityType.Event or WorldEntityType.Chapter &&
        input.TargetId != Guid.Empty &&
        double.IsFinite(input.X) && double.IsFinite(input.Y) &&
        input.X >= 0 && input.Y >= 0 && input.X <= width && input.Y <= height &&
        input.Color?.Trim().Length is not > 32;

    private static async Task<bool> CanUseRouteLinks(AfsanDbContext db, Guid worldId, RouteWrite input,
        CancellationToken ct)
    {
        if (input.StoryId is { } storyId &&
            !await db.Stories.AnyAsync(s => s.Id == storyId && s.WorldId == worldId && s.IsActive, ct))
            return false;
        if (input.EntityType is null || input.EntityId is null) return true;
        return input.EntityType switch
        {
            WorldEntityType.Character => await db.Characters.AnyAsync(c => c.Id == input.EntityId && c.WorldId == worldId, ct),
            WorldEntityType.Group => await db.Factions.AnyAsync(f => f.Id == input.EntityId && f.WorldId == worldId, ct),
            _ => false
        };
    }

    private static async Task<bool> CanUsePinTarget(AfsanDbContext db, Guid worldId, WorldEntityType type, Guid id,
        CancellationToken ct) => type switch
    {
        WorldEntityType.Event => await db.WorldEvents.AnyAsync(e => e.Id == id && e.WorldId == worldId && e.IsActive, ct),
        WorldEntityType.Chapter => await db.Chapters.AnyAsync(c =>
            c.Id == id && c.WorldId == worldId && c.IsActive && c.Story!.IsActive, ct),
        _ => false
    };

    private static object[] ParsePoints(string json)
    {
        try
        {
            using var document = JsonDocument.Parse(string.IsNullOrWhiteSpace(json) ? "[]" : json);
            if (document.RootElement.ValueKind != JsonValueKind.Array) return [];
            return document.RootElement.EnumerateArray().Select(item => (object)new
            {
                x = item.TryGetProperty("x", out var x) && x.TryGetDouble(out var xv) ? xv : 0,
                y = item.TryGetProperty("y", out var y) && y.TryGetDouble(out var yv) ? yv : 0,
                placeId = item.TryGetProperty("placeId", out var place) && place.ValueKind == JsonValueKind.String &&
                    Guid.TryParse(place.GetString(), out var placeId) ? placeId : (Guid?)null,
                label = item.TryGetProperty("label", out var label) && label.ValueKind == JsonValueKind.String
                    ? label.GetString() : null,
                sortOrder = item.TryGetProperty("sortOrder", out var sort) && sort.TryGetDouble(out var sv)
                    ? sv : (double?)null
            }).ToArray();
        }
        catch (JsonException) { return []; }
    }

    internal static Dictionary<Guid, (double X, double Y)> FeaturePositions(string mapJson, List<PlaceMapLink> links)
    {
        var result = new Dictionary<Guid, (double X, double Y)>();
        try
        {
            using var document = JsonDocument.Parse(mapJson);
            var root = document.RootElement;
            foreach (var group in links.GroupBy(l => l.PlaceId))
            {
                foreach (var link in group)
                {
                    if (!root.TryGetProperty(link.FeatureKind, out var features) ||
                        features.ValueKind != JsonValueKind.Array)
                        continue;
                    foreach (var feature in features.EnumerateArray())
                    {
                        if (feature.ValueKind != JsonValueKind.Object ||
                            !feature.TryGetProperty("id", out var id) ||
                            id.ValueKind != JsonValueKind.String ||
                            !id.ValueEquals(link.FeatureId))
                            continue;
                        var point = ReadPoint(feature);
                        if (point is { } value)
                        {
                            result[group.Key] = value;
                            break;
                        }
                    }
                    if (result.ContainsKey(group.Key)) break;
                }
            }
        }
        catch (JsonException) { /* empty overlay places */ }
        return result;
    }

    private static (double X, double Y)? ReadPoint(JsonElement feature)
    {
        if (feature.TryGetProperty("x", out var xEl) && feature.TryGetProperty("y", out var yEl) &&
            xEl.TryGetDouble(out var x) && yEl.TryGetDouble(out var y) && double.IsFinite(x) && double.IsFinite(y))
            return (x, y);
        if (feature.TryGetProperty("label", out var label) && label.ValueKind == JsonValueKind.Object &&
            label.TryGetProperty("x", out var lx) && label.TryGetProperty("y", out var ly) &&
            lx.TryGetDouble(out var labelX) && ly.TryGetDouble(out var labelY) &&
            double.IsFinite(labelX) && double.IsFinite(labelY))
            return (labelX, labelY);
        if (!feature.TryGetProperty("points", out var points) || points.ValueKind != JsonValueKind.Array)
            return null;
        double sumX = 0, sumY = 0;
        var count = 0;
        var values = points.EnumerateArray().Select(p => p.TryGetDouble(out var v) ? v : double.NaN).ToArray();
        for (var i = 0; i + 1 < values.Length; i += 2)
        {
            if (!double.IsFinite(values[i]) || !double.IsFinite(values[i + 1])) continue;
            sumX += values[i];
            sumY += values[i + 1];
            count++;
        }
        return count > 0 ? (sumX / count, sumY / count) : null;
    }

    private static IResult InvalidRoute() =>
        Results.BadRequest(new { message = "عنوان، نقاط یا سبک مسیر نامعتبر است." });
    private static IResult InvalidPin() =>
        Results.BadRequest(new { message = "نوع، هدف یا مختصات پین نامعتبر است." });
    private static IResult InvalidLinks() =>
        Results.BadRequest(new { message = "شخصیت، گروه، داستان یا هدف پین باید در همین جهان باشد." });
}
