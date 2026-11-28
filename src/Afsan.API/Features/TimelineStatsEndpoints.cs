using System.Security.Claims;
using Afsan.Domain.Entities;
using Afsan.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using static Afsan.API.Features.WorldEndpoints;

namespace Afsan.API.Features;

public static class TimelineStatsEndpoints
{
    public static void MapTimelineStats(this WebApplication app)
    {
        app.MapGet("/api/worlds/{worldId:guid}/timeline/stats", Get).RequireAuthorization();
    }

    private static async Task<IResult> Get(Guid worldId, ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct)
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();

        var events = await db.WorldEvents.AsNoTracking()
            .Where(e => e.WorldId == worldId && e.IsActive)
            .Select(e => new { e.Id, e.Era, e.DateLabel, e.CalendarEraId })
            .ToListAsync(ct);
        var totalEvents = events.Count;
        var structuredDateCount = events.Count(e => e.CalendarEraId != null);
        var undatedEventCount = events.Count(e => e.CalendarEraId == null && string.IsNullOrWhiteSpace(e.DateLabel));
        var eventEras = events.Select(e => e.Era?.Trim()).Where(e => !string.IsNullOrEmpty(e)).Distinct(StringComparer.Ordinal).Count();

        var calendar = await CalendarEndpoints.Load(db, worldId, ct);
        var hasCalendar = calendar is not null;
        var calendarEraCount = calendar?.Eras.Length ?? 0;
        var eraCount = Math.Max(eventEras, calendarEraCount);

        var chapters = await db.Chapters.AsNoTracking()
            .Where(c => c.WorldId == worldId && c.IsActive)
            .Select(c => new
            {
                c.Id, c.StoryId, c.Title, c.OrderIndex, c.Summary, c.Status,
                c.PovCharacterId, c.PlaceId, c.TimelineEventId, c.Version
            })
            .ToListAsync(ct);
        var totalChapters = chapters.Count;
        var linkedChapters = chapters.Count(c => c.TimelineEventId != null);
        var anchorPct = totalChapters == 0 ? 0.0 : 100.0 * linkedChapters / totalChapters;

        var storyIds = chapters.Select(c => c.StoryId).Distinct().ToArray();
        var storyTitles = await db.Stories.AsNoTracking()
            .Where(s => s.WorldId == worldId && storyIds.Contains(s.Id))
            .ToDictionaryAsync(s => s.Id, s => s.Title, ct);

        var mapPinnedEvents = await db.MapStoryPins.AsNoTracking()
            .CountAsync(p => p.WorldId == worldId && p.IsActive && p.PinType == WorldEntityType.Event, ct);

        var structuredCoveragePct = totalEvents == 0 ? 0.0 : Math.Round(100.0 * structuredDateCount / totalEvents, 1);

        var milestones = BuildMilestones(totalEvents, hasCalendar, eraCount, calendarEraCount, eventEras,
            structuredDateCount, totalChapters, anchorPct, mapPinnedEvents);
        var unlocked = milestones.Where(m => m.Unlocked).ToList();
        var rank = unlocked.Count == 0 ? null : unlocked[^1];
        var loreScore = LoreScore(totalEvents, structuredCoveragePct, totalChapters, anchorPct, hasCalendar, mapPinnedEvents);

        var unanchored = chapters.Where(c => c.TimelineEventId == null)
            .OrderBy(c => storyTitles.GetValueOrDefault(c.StoryId) ?? "")
            .ThenBy(c => c.OrderIndex)
            .Select(c => new
            {
                c.Id,
                c.StoryId,
                storyTitle = storyTitles.GetValueOrDefault(c.StoryId) ?? "",
                c.Title,
                c.OrderIndex,
                c.Summary,
                c.Status,
                povCharacterId = c.PovCharacterId,
                placeId = c.PlaceId,
                version = Version(c.Version)
            });

        return Results.Ok(new
        {
            totalEvents,
            structuredDateCount,
            structuredCoveragePct,
            eraCount,
            linkedChapters,
            totalChapters,
            mapPinnedEvents,
            undatedEventCount,
            hasCalendar,
            loreScore,
            rank = rank is null ? null : new { rank.Id, rank.Title },
            milestones,
            unanchoredChapters = unanchored
        });
    }

    private sealed record Milestone(string Id, string Title, string Condition, bool Unlocked, double Progress);

    private static List<Milestone> BuildMilestones(int totalEvents, bool hasCalendar, int eraCount, int calendarEraCount,
        int eventEras, int structuredDateCount, int totalChapters, double anchorPct, int mapPinnedEvents)
    {
        var first = ProgressToward(totalEvents, 1);
        var calendar = hasCalendar ? 100.0 : 0.0;
        var eraTarget = Math.Max(eventEras, calendarEraCount) >= 2 || eraCount >= 2;
        var eraProgress = eraTarget ? 100.0 : ProgressToward(Math.Max(eventEras, calendarEraCount), 2);
        var livingByStruct = ProgressToward(structuredDateCount, 5);
        var livingByAnchor = totalChapters == 0 ? 0.0 : Math.Min(100.0, anchorPct / 0.5);
        var living = Math.Max(livingByStruct, livingByAnchor);
        var livingUnlocked = structuredDateCount >= 5 || (totalChapters > 0 && anchorPct >= 50);

        var masterParts = new[]
        {
            ProgressToward(totalEvents, 10),
            hasCalendar ? 100.0 : 0.0,
            totalChapters == 0 ? 0.0 : Math.Min(100.0, anchorPct / 0.8),
            mapPinnedEvents >= 1 ? 100.0 : 0.0
        };
        var master = masterParts.Average();
        var masterUnlocked = totalEvents >= 10 && hasCalendar &&
            (totalChapters == 0 ? false : anchorPct >= 80) && mapPinnedEvents >= 1;
        // When there are no chapters, master still requires 80% anchors — treat as locked until chapters exist.
        if (totalChapters == 0) masterUnlocked = false;

        return
        [
            new("first_spark", "جرقهٔ نخست", "حداقل یک رویداد در گاه‌شمار", first >= 100, first),
            new("calendar_architect", "معمار تقویم", "ساخت تقویم جهان", calendar >= 100, calendar),
            new("era_weaver", "بافندهٔ اعصار", "دست‌کم دو عصر در گاه‌شمار یا تقویم", eraProgress >= 100, eraProgress),
            new("living_world", "جهان زنده", "۵ رویداد تاریخ‌دار یا اتصال ۵۰٪ فصل‌ها", livingUnlocked, Math.Round(living, 1)),
            new("master_chronicler", "گاه‌نگار استاد", "۱۰ رویداد، تقویم، ۸۰٪ فصل‌ها، و یک پین نقشه",
                masterUnlocked, Math.Round(master, 1))
        ];
    }

    private static double ProgressToward(int value, int target) =>
        target <= 0 ? 100 : Math.Min(100.0, Math.Round(100.0 * value / target, 1));

    private static int LoreScore(int totalEvents, double structuredPct, int totalChapters, double anchorPct,
        bool hasCalendar, int mapPinned)
    {
        var eventScore = Math.Min(25.0, totalEvents * 2.5);
        var structuredScore = structuredPct * 0.25;
        var anchorScore = totalChapters == 0 ? 10.0 : anchorPct * 0.25;
        var calendarScore = hasCalendar ? 15.0 : 0.0;
        var pinScore = mapPinned > 0 ? 10.0 : 0.0;
        return (int)Math.Clamp(Math.Round(eventScore + structuredScore + anchorScore + calendarScore + pinScore), 0, 100);
    }
}
