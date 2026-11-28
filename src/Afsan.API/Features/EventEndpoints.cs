using System.Security.Claims;
using System.Text.Json;
using Afsan.Application.Lore;
using Afsan.Domain.Entities;
using Afsan.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using static Afsan.API.Features.WorldEndpoints;

namespace Afsan.API.Features;

public static class EventEndpoints
{
    public sealed record ParticipantWrite(WorldEntityType EntityType, Guid EntityId, string? Role);
    public sealed record EventWrite(string? Title, string? Summary, JsonElement? ContentJson, string? Era, string? DateLabel,
        double? SortOrder, string? Category, string? Color, Guid? PlaceId, string? Version, ParticipantWrite?[]? Participants,
        Guid? CalendarEraId = null, int? CalendarYear = null, int? CalendarMonth = null, int? CalendarDay = null,
        bool? UseStructuredDate = null);
    public sealed record ReorderWrite(Guid[]? OrderedIds);

    private static readonly HashSet<string> Categories = ["battle", "political", "personal", "myth", "other"];

    public static void MapEvents(this WebApplication app)
    {
        var events = app.MapGroup("/api/worlds/{worldId:guid}/events").RequireAuthorization();
        events.MapGet("", List);
        events.MapPost("", Create);
        events.MapPut("/reorder", Reorder);
        events.MapGet("/{eventId:guid}", Get);
        events.MapPut("/{eventId:guid}", Update);
        events.MapDelete("/{eventId:guid}", Deactivate);
    }

    private static IQueryable<WorldEvent> Active(AfsanDbContext db, Guid worldId) =>
        db.WorldEvents.Where(e => e.WorldId == worldId && e.IsActive);

    private static IQueryable<WorldEvent> Owned(AfsanDbContext db, Guid uid, Guid worldId) =>
        Active(db, worldId).Where(e => OwnedWorlds(db, uid).Any(w => w.Id == e.WorldId));

    private static async Task<IResult> List(Guid worldId, string? era, string? category, Guid? placeId, Guid? characterId,
        ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct)
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        var query = Active(db, worldId).AsNoTracking();
        if (!string.IsNullOrWhiteSpace(era)) query = query.Where(e => e.Era == era.Trim());
        if (!string.IsNullOrWhiteSpace(category)) query = query.Where(e => e.Category == category.Trim());
        if (placeId is { } place) query = query.Where(e => e.PlaceId == place);
        if (characterId is { } character)
            query = query.Where(e => db.WorldEventParticipants.Any(p =>
                p.EventId == e.Id && p.IsActive && p.EntityType == WorldEntityType.Character && p.EntityId == character));

        var rows = await query.OrderBy(e => e.SortOrder).ThenBy(e => e.Id).ToListAsync(ct);
        var eventIds = rows.Select(e => e.Id).ToArray();
        var participants = await db.WorldEventParticipants.AsNoTracking()
            .Where(p => eventIds.Contains(p.EventId) && p.IsActive).ToListAsync(ct);
        var entities = await ConnectedLore.Resolve(db, worldId,
            participants.Select(p => new EntityKey(p.EntityType, p.EntityId))
                .Concat(rows.Where(e => e.PlaceId is not null).Select(e => new EntityKey(WorldEntityType.Place, e.PlaceId!.Value))), ct);
        var (chaptersByEvent, pinned) = await CardExtras(db, worldId, eventIds, ct);

        return Results.Ok(rows.Select(e => Summary(e, participants.Where(p => p.EventId == e.Id), entities,
            chaptersByEvent.GetValueOrDefault(e.Id), pinned.Contains(e.Id))));
    }

    private static async Task<IResult> Get(Guid worldId, Guid eventId, ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct)
    {
        var entry = await Owned(db, user.UserId(), worldId).AsNoTracking().SingleOrDefaultAsync(e => e.Id == eventId, ct);
        if (entry is null) return Results.NotFound();
        var participants = await db.WorldEventParticipants.AsNoTracking()
            .Where(p => p.EventId == eventId && p.IsActive).ToListAsync(ct);
        var entities = await ConnectedLore.Resolve(db, worldId,
            participants.Select(p => new EntityKey(p.EntityType, p.EntityId))
                .Concat(entry.PlaceId is { } place ? [new EntityKey(WorldEntityType.Place, place)] : []), ct);
        var (chaptersByEvent, pinned) = await CardExtras(db, worldId, [eventId], ct);
        return Results.Ok(Detail(entry, participants, entities,
            chaptersByEvent.GetValueOrDefault(eventId), pinned.Contains(eventId)));
    }

    private static async Task<(Dictionary<Guid, object[]> Chapters, HashSet<Guid> Pinned)> CardExtras(
        AfsanDbContext db, Guid worldId, Guid[] eventIds, CancellationToken ct)
    {
        if (eventIds.Length == 0) return (new(), new());
        var chapters = await db.Chapters.AsNoTracking()
            .Where(c => c.WorldId == worldId && c.IsActive && c.TimelineEventId != null && eventIds.Contains(c.TimelineEventId.Value))
            .OrderBy(c => c.OrderIndex)
            .Select(c => new { c.Id, c.StoryId, c.Title, c.OrderIndex, EventId = c.TimelineEventId!.Value })
            .ToListAsync(ct);
        var chaptersByEvent = chapters.GroupBy(c => c.EventId)
            .ToDictionary(g => g.Key, g => g.Select(c => (object)new { c.Id, c.StoryId, c.Title, c.OrderIndex }).ToArray());
        var pinned = await db.MapStoryPins.AsNoTracking()
            .Where(p => p.WorldId == worldId && p.IsActive && p.PinType == WorldEntityType.Event && eventIds.Contains(p.TargetId))
            .Select(p => p.TargetId)
            .ToListAsync(ct);
        return (chaptersByEvent, pinned.ToHashSet());
    }

    private static Task<IResult> Create(Guid worldId, EventWrite input, ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct) =>
        InTransaction(db, async () =>
        {
            if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
            if (!Valid(input)) return Invalid();
            var participants = Participants(input);
            if (!await CanUsePlace(db, worldId, input.PlaceId, ct) || !await CanUseParticipants(db, worldId, participants, ct))
                return InvalidLinks();

            var entry = new WorldEvent { Id = Guid.NewGuid(), WorldId = worldId };
            if (!await Apply(db, entry, input, ct)) return CalendarEndpoints.Invalid();
            var synced = await ConnectedLore.ApplyContent(db, worldId, new(WorldEntityType.Event, entry.Id),
                null, input.ContentJson, ct);
            if (!synced.Ok) return ConnectedLore.Invalid();
            if (input.ContentJson is { } content) entry.ContentJson = content.GetRawText();

            db.WorldEvents.Add(entry);
            db.WorldEventParticipants.AddRange(participants.Select(item => new WorldEventParticipant
            {
                Id = Guid.NewGuid(), EventId = entry.Id, EntityType = item.Type, EntityId = item.Id, Role = item.Role
            }));
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/worlds/{worldId}/events/{entry.Id}", new { entry.Id, version = Version(entry.Version) });
        }, ct);

    private static Task<IResult> Update(Guid worldId, Guid eventId, EventWrite input, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        var entry = await Owned(db, user.UserId(), worldId).SingleOrDefaultAsync(e => e.Id == eventId, ct);
        if (entry is null) return Results.NotFound();
        if (input.Version != Version(entry.Version)) return Stale();
        if (!Valid(input)) return Invalid();
        var participants = Participants(input);
        if (!await CanUsePlace(db, worldId, input.PlaceId, ct) || !await CanUseParticipants(db, worldId, participants, ct))
            return InvalidLinks();

        if (!await Apply(db, entry, input, ct)) return CalendarEndpoints.Invalid();
        var synced = await ConnectedLore.ApplyContent(db, worldId, new(WorldEntityType.Event, eventId),
            entry.ContentJson, input.ContentJson, ct);
        if (!synced.Ok) return ConnectedLore.Invalid();
        if (input.ContentJson is { } content) entry.ContentJson = content.GetRawText();

        var existing = await db.WorldEventParticipants.Where(p => p.EventId == eventId).ToListAsync(ct);
        var kept = new HashSet<(WorldEntityType, Guid)>();
        foreach (var item in participants)
        {
            kept.Add((item.Type, item.Id));
            var match = existing.FirstOrDefault(p => p.EntityType == item.Type && p.EntityId == item.Id);
            if (match is null)
            {
                db.WorldEventParticipants.Add(new WorldEventParticipant
                {
                    Id = Guid.NewGuid(), EventId = eventId, EntityType = item.Type, EntityId = item.Id, Role = item.Role
                });
            }
            else
            {
                match.Role = item.Role;
                match.IsActive = true;
            }
        }
        foreach (var row in existing.Where(p => !kept.Contains((p.EntityType, p.EntityId))))
            row.IsActive = false;

        return await TrySave(db, ct) ? Results.Ok(new { version = Version(entry.Version) }) : Stale();
    }, ct);

    private static Task<IResult> Deactivate(Guid worldId, Guid eventId, HttpContext context, AfsanDbContext db,
        CancellationToken ct) => InTransaction(db, async () =>
    {
        var entry = await Owned(db, context.User.UserId(), worldId).SingleOrDefaultAsync(e => e.Id == eventId, ct);
        if (entry is null) return Results.NotFound();
        if (context.Request.Headers.IfMatch.ToString() != Version(entry.Version)) return Stale();
        entry.IsActive = false;
        await db.WorldEventParticipants.Where(p => p.EventId == eventId && p.IsActive)
            .ExecuteUpdateAsync(setters => setters.SetProperty(p => p.IsActive, false), ct);
        await ConnectedLore.RemoveConnections(db, worldId, new(WorldEntityType.Event, eventId), ct);
        return await TrySave(db, ct) ? Results.NoContent() : Stale();
    }, ct);

    private static Task<IResult> Reorder(Guid worldId, ReorderWrite input, ClaimsPrincipal user, AfsanDbContext db,
        CancellationToken ct) => InTransaction(db, async () =>
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        if (input.OrderedIds is null || input.OrderedIds.Length == 0 ||
            input.OrderedIds.Distinct().Count() != input.OrderedIds.Length)
            return Results.BadRequest(new { message = "ترتیب رویدادها نامعتبر است." });

        var free = await Active(db, worldId).Where(e => e.CalendarEraId == null).ToListAsync(ct);
        if (free.Count != input.OrderedIds.Length ||
            free.Select(e => e.Id).ToHashSet().SetEquals(input.OrderedIds) is false)
            return Results.BadRequest(new { message = "فقط رویدادهای بدون تاریخ ساخت‌یافته را می‌توان دوباره مرتب کرد." });

        var order = input.OrderedIds.Select((id, index) => (id, index)).ToDictionary(x => x.id, x => (double)x.index);
        foreach (var entry in free) entry.SortOrder = order[entry.Id];
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }, ct);

    private static object Summary(WorldEvent entry, IEnumerable<WorldEventParticipant> participants,
        Dictionary<EntityKey, ConnectedLore.Entry> entities,
        IEnumerable<object>? linkedChapters = null, bool isMapPinned = false) => new
    {
        entry.Id, entry.Title, entry.Summary, entry.Era, entry.DateLabel, entry.SortOrder, entry.Category, entry.Color,
        entry.CalendarEraId, entry.CalendarYear, entry.CalendarMonth, entry.CalendarDay,
        place = entry.PlaceId is { } place ? entities.GetValueOrDefault(new(WorldEntityType.Place, place)) : null,
        participants = participants.Select(p => new
        {
            p.EntityType, p.EntityId, p.Role,
            entity = entities.GetValueOrDefault(new(p.EntityType, p.EntityId))
        }).Where(p => p.entity is not null),
        linkedChapters = linkedChapters ?? [],
        isMapPinned,
        version = Version(entry.Version)
    };

    private static object Detail(WorldEvent entry, IEnumerable<WorldEventParticipant> participants,
        Dictionary<EntityKey, ConnectedLore.Entry> entities,
        IEnumerable<object>? linkedChapters = null, bool isMapPinned = false) => new
    {
        entry.Id, entry.Title, entry.Summary, entry.Era, entry.DateLabel, entry.SortOrder, entry.Category, entry.Color,
        entry.CalendarEraId, entry.CalendarYear, entry.CalendarMonth, entry.CalendarDay,
        contentJson = ConnectedLore.ReadJson(entry.ContentJson),
        place = entry.PlaceId is { } place ? entities.GetValueOrDefault(new(WorldEntityType.Place, place)) : null,
        placeId = entry.PlaceId,
        participants = participants.Select(p => new
        {
            p.EntityType, p.EntityId, p.Role,
            entity = entities.GetValueOrDefault(new(p.EntityType, p.EntityId))
        }).Where(p => p.entity is not null),
        linkedChapters = linkedChapters ?? [],
        isMapPinned,
        version = Version(entry.Version)
    };

    private static async Task<bool> Apply(AfsanDbContext db, WorldEvent entry, EventWrite input, CancellationToken ct)
    {
        var supplied = input.CalendarEraId.HasValue || input.CalendarYear.HasValue ||
            input.CalendarMonth.HasValue || input.CalendarDay.HasValue;
        var date = CalendarDateService.DateOf(entry);
        if (supplied || input.UseStructuredDate == true)
        {
            if (input.UseStructuredDate == false || input.CalendarEraId is not Guid era || input.CalendarYear is not int year ||
                input.CalendarMonth is not int month || input.CalendarDay is not int day) return false;
            date = new(era, year, month, day);
        }
        if (input.UseStructuredDate == false) date = null;
        entry.Title = input.Title!.Trim();
        entry.Summary = string.IsNullOrWhiteSpace(input.Summary) ? null : input.Summary.Trim();
        entry.Era = string.IsNullOrWhiteSpace(input.Era) ? null : input.Era.Trim();
        entry.DateLabel = string.IsNullOrWhiteSpace(input.DateLabel) ? null : input.DateLabel.Trim();
        entry.SortOrder = input.SortOrder ?? 0;
        entry.Category = string.IsNullOrWhiteSpace(input.Category) ? null : input.Category.Trim();
        entry.Color = string.IsNullOrWhiteSpace(input.Color) ? null : input.Color.Trim();
        entry.PlaceId = input.PlaceId;
        if (date is not null)
        {
            var calendar = await CalendarEndpoints.Load(db, entry.WorldId, ct);
            if (calendar is null || CalendarDateService.Format(calendar, date) is not { } formatted) return false;
            CalendarDateService.Apply(entry, date, formatted);
        }
        else
        {
            entry.CalendarEraId = null;
            entry.CalendarYear = entry.CalendarMonth = entry.CalendarDay = null;
        }
        return true;
    }

    private static bool Valid(EventWrite input) =>
        !string.IsNullOrWhiteSpace(input.Title) && input.Title.Trim().Length <= 200 &&
        input.Summary?.Trim().Length is not > 500 &&
        input.Era?.Trim().Length is not > 100 &&
        input.DateLabel?.Trim().Length is not > 100 &&
        (input.SortOrder is not double sort || double.IsFinite(sort)) &&
        (input.Category is null or "" || Categories.Contains(input.Category.Trim())) &&
        input.Color?.Trim().Length is not > 32 &&
        (input.Participants is null || input.Participants.Length <= 100 &&
            input.Participants.All(p => p is not null &&
                p.EntityType is WorldEntityType.Character or WorldEntityType.Group &&
                p.EntityId != Guid.Empty && p.Role?.Trim().Length is not > 100) &&
            input.Participants.Select(p => (p!.EntityType, p.EntityId)).Distinct().Count() == input.Participants.Length);

    private static List<(WorldEntityType Type, Guid Id, string? Role)> Participants(EventWrite input) =>
        (input.Participants ?? []).Select(p => (p!.EntityType, p.EntityId, string.IsNullOrWhiteSpace(p.Role) ? null : p.Role.Trim()))
            .ToList();

    private static async Task<bool> CanUsePlace(AfsanDbContext db, Guid worldId, Guid? placeId, CancellationToken ct) =>
        placeId is null || await db.Places.AnyAsync(p => p.Id == placeId && p.WorldId == worldId, ct);

    private static async Task<bool> CanUseParticipants(AfsanDbContext db, Guid worldId,
        List<(WorldEntityType Type, Guid Id, string? Role)> participants, CancellationToken ct)
    {
        foreach (var group in participants.GroupBy(p => p.Type))
        {
            var ids = group.Select(p => p.Id).ToArray();
            var count = group.Key switch
            {
                WorldEntityType.Character => await db.Characters.CountAsync(c => c.WorldId == worldId && ids.Contains(c.Id), ct),
                WorldEntityType.Group => await db.Factions.CountAsync(f => f.WorldId == worldId && ids.Contains(f.Id), ct),
                _ => -1
            };
            if (count != ids.Length) return false;
        }
        return true;
    }

    private static IResult Invalid() => Results.BadRequest(new { message = "عنوان، دسته یا شرکت‌کنندگان رویداد نامعتبر است." });
    private static IResult InvalidLinks() => Results.BadRequest(new { message = "مکان و شرکت‌کنندگان باید در همین جهان باشند." });
}
