using System.Security.Claims;
using System.Text.Json;
using Afsan.Application.Lore;
using Afsan.Domain.Entities;
using Afsan.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using static Afsan.API.Features.WorldEndpoints;

namespace Afsan.API.Features;

public static class StoryEndpoints
{
    public sealed record StoryWrite(string? Title, string? Synopsis, string? CoverUrl, string? Status, string? Version);
    public sealed record ChapterWrite(string? Title, string? Summary, JsonElement? ContentJson, Guid? PovCharacterId,
        Guid? PlaceId, Guid? TimelineEventId, string? Status, string? Version);
    public sealed record ReorderWrite(Guid[]? OrderedIds);
    public sealed record WritingSprintWrite(Guid? StoryId, Guid? ChapterId, DateTime StartedAtUtc, DateTime EndedAtUtc,
        int FocusMinutes, int TargetMinutes, int WordsWritten, bool Completed);

    private static readonly HashSet<string> StoryStatuses = ["draft", "in_progress", "completed"];
    private static readonly HashSet<string> ChapterStatuses = ["outline", "draft", "revised", "final"];

    public static void MapStories(this WebApplication app)
    {
        var world = app.MapGroup("/api/worlds/{worldId:guid}").RequireAuthorization();
        var stories = world.MapGroup("/stories");
        stories.MapGet("", ListStories);
        stories.MapPost("", CreateStory);
        stories.MapPut("/{storyId:guid}", UpdateStory);
        stories.MapDelete("/{storyId:guid}", DeactivateStory);
        stories.MapGet("/{storyId:guid}/recap", StoryRecap);

        var chapters = stories.MapGroup("/{storyId:guid}/chapters");
        chapters.MapGet("", ListChapters);
        chapters.MapPost("", CreateChapter);
        chapters.MapPut("/reorder", ReorderChapters);
        chapters.MapGet("/{chapterId:guid}", GetChapter);
        chapters.MapPut("/{chapterId:guid}", UpdateChapter);
        chapters.MapDelete("/{chapterId:guid}", DeactivateChapter);

        world.MapGet("/writing-today", WritingToday);
        world.MapPost("/writing-sprints", CreateWritingSprint);
        world.MapGet("/writing-heatmap", WritingHeatmap);
    }

    private static IQueryable<Story> ActiveStories(AfsanDbContext db, Guid worldId) =>
        db.Stories.Where(s => s.WorldId == worldId && s.IsActive);

    private static IQueryable<Story> OwnedStories(AfsanDbContext db, Guid uid, Guid worldId) =>
        ActiveStories(db, worldId).Where(s => OwnedWorlds(db, uid).Any(w => w.Id == s.WorldId));

    private static IQueryable<Chapter> ActiveChapters(AfsanDbContext db, Guid worldId, Guid storyId) =>
        db.Chapters.Where(c => c.WorldId == worldId && c.StoryId == storyId && c.IsActive);

    private static async Task<IResult> ListStories(Guid worldId, ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct)
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        var stories = await ActiveStories(db, worldId).AsNoTracking()
            .OrderBy(s => s.Title).ThenBy(s => s.Id).ToListAsync(ct);
        var storyIds = stories.Select(s => s.Id).ToArray();
        var stats = await db.Chapters.AsNoTracking()
            .Where(c => storyIds.Contains(c.StoryId) && c.IsActive)
            .GroupBy(c => c.StoryId)
            .Select(g => new { StoryId = g.Key, ChapterCount = g.Count(), WordCount = g.Sum(c => c.WordCount) })
            .ToDictionaryAsync(g => g.StoryId, ct);
        return Results.Ok(stories.Select(s =>
        {
            stats.TryGetValue(s.Id, out var stat);
            return new
            {
                s.Id, s.Title, s.Synopsis, s.CoverUrl, s.Status,
                chapterCount = stat?.ChapterCount ?? 0,
                wordCount = stat?.WordCount ?? 0,
                version = Version(s.Version)
            };
        }));
    }

    private static Task<IResult> CreateStory(Guid worldId, StoryWrite input, ClaimsPrincipal user, AfsanDbContext db,
        CancellationToken ct) => InTransaction(db, async () =>
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        if (!ValidStory(input)) return InvalidStory();
        var story = new Story { Id = Guid.NewGuid(), WorldId = worldId };
        ApplyStory(story, input);
        db.Stories.Add(story);
        await db.SaveChangesAsync(ct);
        return Results.Created($"/api/worlds/{worldId}/stories/{story.Id}", new { story.Id, version = Version(story.Version) });
    }, ct);

    private static Task<IResult> UpdateStory(Guid worldId, Guid storyId, StoryWrite input, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        var story = await OwnedStories(db, user.UserId(), worldId).SingleOrDefaultAsync(s => s.Id == storyId, ct);
        if (story is null) return Results.NotFound();
        if (input.Version != Version(story.Version)) return Stale();
        if (!ValidStory(input)) return InvalidStory();
        ApplyStory(story, input);
        return await TrySave(db, ct) ? Results.Ok(new { version = Version(story.Version) }) : Stale();
    }, ct);

    private static Task<IResult> DeactivateStory(Guid worldId, Guid storyId, HttpContext context, AfsanDbContext db,
        CancellationToken ct) => InTransaction(db, async () =>
    {
        var story = await OwnedStories(db, context.User.UserId(), worldId).SingleOrDefaultAsync(s => s.Id == storyId, ct);
        if (story is null) return Results.NotFound();
        if (context.Request.Headers.IfMatch.ToString() != Version(story.Version)) return Stale();
        story.IsActive = false;
        var chapters = await ActiveChapters(db, worldId, storyId).ToListAsync(ct);
        var chapterIds = chapters.Select(c => c.Id).ToList();
        foreach (var chapter in chapters)
        {
            chapter.IsActive = false;
            await ConnectedLore.RemoveConnections(db, worldId, new(WorldEntityType.Chapter, chapter.Id), ct);
        }
        if (chapterIds.Count > 0)
        {
            foreach (var summary in await db.ChapterSummaries
                .Where(s => s.WorldId == worldId && s.IsActive && chapterIds.Contains(s.ChapterId)).ToListAsync(ct))
                summary.IsActive = false;
            await ChapterCastSync.DeactivateForChapters(db, worldId, chapterIds, ct);
        }
        return await TrySave(db, ct) ? Results.NoContent() : Stale();
    }, ct);

    private static async Task<IResult> StoryRecap(Guid worldId, Guid storyId, ClaimsPrincipal user, AfsanDbContext db,
        CancellationToken ct)
    {
        if (!await OwnedStories(db, user.UserId(), worldId).AnyAsync(s => s.Id == storyId, ct)) return Results.NotFound();
        var chapters = await ActiveChapters(db, worldId, storyId).AsNoTracking()
            .OrderBy(c => c.OrderIndex).ThenBy(c => c.Id).ToListAsync(ct);
        var chapterIds = chapters.Select(c => c.Id).ToArray();
        var summaries = await db.ChapterSummaries.AsNoTracking()
            .Where(s => s.WorldId == worldId && s.IsActive && chapterIds.Contains(s.ChapterId))
            .ToDictionaryAsync(s => s.ChapterId, ct);
        return Results.Ok(chapters.Select(chapter =>
        {
            summaries.TryGetValue(chapter.Id, out var summary);
            var hash = ChapterSummarySupport.ContentHash(chapter);
            return new
            {
                chapterId = chapter.Id,
                chapter.OrderIndex,
                chapter.Title,
                chapter.Status,
                chapter.WordCount,
                logline = summary?.Logline,
                keyBeats = summary is null ? Array.Empty<string>() : ChapterSummarySupport.ReadStrings(summary.KeyBeatsJson),
                hasAiSummary = summary is not null,
                isStale = summary is not null && summary.SourceContentHash != hash
            };
        }));
    }

    private static async Task<IResult> ListChapters(Guid worldId, Guid storyId, ClaimsPrincipal user, AfsanDbContext db,
        CancellationToken ct)
    {
        if (!await OwnedStories(db, user.UserId(), worldId).AnyAsync(s => s.Id == storyId, ct)) return Results.NotFound();
        var rows = await ActiveChapters(db, worldId, storyId).AsNoTracking()
            .OrderBy(c => c.OrderIndex).ThenBy(c => c.Id).ToListAsync(ct);
        var keys = rows.SelectMany(c => new EntityKey?[]
        {
            c.PovCharacterId is { } pov ? new EntityKey(WorldEntityType.Character, pov) : null,
            c.PlaceId is { } place ? new EntityKey(WorldEntityType.Place, place) : null,
            c.TimelineEventId is { } ev ? new EntityKey(WorldEntityType.Event, ev) : null
        }).OfType<EntityKey>();
        var entities = await ConnectedLore.Resolve(db, worldId, keys, ct);
        var covers = await CoverUrls(db, worldId, rows.Select(c => c.Id), ct);
        return Results.Ok(rows.Select(c => ChapterCard(c, entities, covers.GetValueOrDefault(c.Id))));
    }

    private static async Task<IResult> GetChapter(Guid worldId, Guid storyId, Guid chapterId, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct)
    {
        if (!await OwnedStories(db, user.UserId(), worldId).AnyAsync(s => s.Id == storyId, ct)) return Results.NotFound();
        var chapter = await ActiveChapters(db, worldId, storyId).AsNoTracking()
            .SingleOrDefaultAsync(c => c.Id == chapterId, ct);
        if (chapter is null) return Results.NotFound();
        var entities = await ConnectedLore.Resolve(db, worldId, ChapterKeys(chapter), ct);
        var covers = await CoverUrls(db, worldId, [chapter.Id], ct);
        return Results.Ok(ChapterDetail(chapter, entities, covers.GetValueOrDefault(chapter.Id)));
    }

    private static Task<IResult> CreateChapter(Guid worldId, Guid storyId, ChapterWrite input, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        if (!await OwnedStories(db, user.UserId(), worldId).AnyAsync(s => s.Id == storyId, ct)) return Results.NotFound();
        if (!ValidChapter(input)) return InvalidChapter();
        if (!await CanUseLinks(db, worldId, input, ct)) return InvalidLinks();

        var order = await ActiveChapters(db, worldId, storyId).Select(c => (int?)c.OrderIndex).MaxAsync(ct) ?? -1;
        var chapter = new Chapter
        {
            Id = Guid.NewGuid(), StoryId = storyId, WorldId = worldId, OrderIndex = order + 1
        };
        ApplyChapter(chapter, input);
        var synced = await ConnectedLore.ApplyContent(db, worldId, new(WorldEntityType.Chapter, chapter.Id),
            null, input.ContentJson, ct);
        if (!synced.Ok) return ConnectedLore.Invalid();
        var previousWords = 0;
        if (input.ContentJson is { } content)
        {
            chapter.ContentJson = content.GetRawText();
            chapter.WordCount = ConnectedLore.WordCount(synced.Text);
        }

        db.Chapters.Add(chapter);
        await TrackWriting(db, worldId, previousWords, chapter.WordCount, ct);
        await ChapterCastSync.SyncFromChapterSave(db, worldId, storyId, chapter.Id, chapter.PovCharacterId,
            input.ContentJson is null ? null : synced.Text, ct);
        await db.SaveChangesAsync(ct);
        return Results.Created($"/api/worlds/{worldId}/stories/{storyId}/chapters/{chapter.Id}",
            new { chapter.Id, version = Version(chapter.Version) });
    }, ct);

    private static Task<IResult> UpdateChapter(Guid worldId, Guid storyId, Guid chapterId, ChapterWrite input,
        ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        if (!await OwnedStories(db, user.UserId(), worldId).AnyAsync(s => s.Id == storyId, ct)) return Results.NotFound();
        var chapter = await ActiveChapters(db, worldId, storyId).SingleOrDefaultAsync(c => c.Id == chapterId, ct);
        if (chapter is null) return Results.NotFound();
        if (input.Version != Version(chapter.Version)) return Stale();
        if (!ValidChapter(input)) return InvalidChapter();
        if (!await CanUseLinks(db, worldId, input, ct)) return InvalidLinks();

        ApplyChapter(chapter, input);
        var previousWords = chapter.WordCount;
        var synced = await ConnectedLore.ApplyContent(db, worldId, new(WorldEntityType.Chapter, chapterId),
            chapter.ContentJson, input.ContentJson, ct);
        if (!synced.Ok) return ConnectedLore.Invalid();
        if (input.ContentJson is { } content)
        {
            chapter.ContentJson = content.GetRawText();
            chapter.WordCount = ConnectedLore.WordCount(synced.Text);
        }
        await TrackWriting(db, worldId, previousWords, chapter.WordCount, ct);
        await ChapterCastSync.SyncFromChapterSave(db, worldId, storyId, chapterId, chapter.PovCharacterId,
            input.ContentJson is null ? null : synced.Text, ct);

        return await TrySave(db, ct)
            ? Results.Ok(new { version = Version(chapter.Version), wordCount = chapter.WordCount })
            : Stale();
    }, ct);

    private static Task<IResult> DeactivateChapter(Guid worldId, Guid storyId, Guid chapterId, HttpContext context,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        if (!await OwnedStories(db, context.User.UserId(), worldId).AnyAsync(s => s.Id == storyId, ct))
            return Results.NotFound();
        var chapter = await ActiveChapters(db, worldId, storyId).SingleOrDefaultAsync(c => c.Id == chapterId, ct);
        if (chapter is null) return Results.NotFound();
        if (context.Request.Headers.IfMatch.ToString() != Version(chapter.Version)) return Stale();
        chapter.IsActive = false;
        await ConnectedLore.RemoveConnections(db, worldId, new(WorldEntityType.Chapter, chapterId), ct);
        foreach (var summary in await db.ChapterSummaries
            .Where(s => s.WorldId == worldId && s.ChapterId == chapterId && s.IsActive).ToListAsync(ct))
            summary.IsActive = false;
        foreach (var image in await db.ChapterImages
            .Where(s => s.WorldId == worldId && s.ChapterId == chapterId && s.IsActive).ToListAsync(ct))
        {
            image.IsActive = false;
            image.IsCover = false;
        }
        await ChapterCastSync.DeactivateForChapters(db, worldId, [chapterId], ct);
        return await TrySave(db, ct) ? Results.NoContent() : Stale();
    }, ct);

    private static Task<IResult> ReorderChapters(Guid worldId, Guid storyId, ReorderWrite input, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        if (!await OwnedStories(db, user.UserId(), worldId).AnyAsync(s => s.Id == storyId, ct)) return Results.NotFound();
        if (input.OrderedIds is null || input.OrderedIds.Length == 0 ||
            input.OrderedIds.Distinct().Count() != input.OrderedIds.Length)
            return Results.BadRequest(new { message = "ترتیب فصل‌ها نامعتبر است." });

        var chapters = await ActiveChapters(db, worldId, storyId).ToListAsync(ct);
        if (chapters.Count != input.OrderedIds.Length ||
            chapters.Select(c => c.Id).ToHashSet().SetEquals(input.OrderedIds) is false)
            return Results.BadRequest(new { message = "همهٔ فصل‌های فعال باید در ترتیب باشند." });

        var order = input.OrderedIds.Select((id, index) => (id, index)).ToDictionary(x => x.id, x => x.index);
        foreach (var chapter in chapters) chapter.OrderIndex = order[chapter.Id];
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }, ct);

    private static object ChapterCard(Chapter chapter, Dictionary<EntityKey, ConnectedLore.Entry> entities, string? coverImageUrl = null) => new
    {
        chapter.Id, chapter.StoryId, chapter.Title, chapter.OrderIndex, chapter.Summary, chapter.WordCount, chapter.Status,
        coverImageUrl,
        povCharacterId = chapter.PovCharacterId, placeId = chapter.PlaceId, timelineEventId = chapter.TimelineEventId,
        pov = chapter.PovCharacterId is { } pov ? entities.GetValueOrDefault(new(WorldEntityType.Character, pov)) : null,
        place = chapter.PlaceId is { } place ? entities.GetValueOrDefault(new(WorldEntityType.Place, place)) : null,
        timelineEvent = chapter.TimelineEventId is { } ev ? entities.GetValueOrDefault(new(WorldEntityType.Event, ev)) : null,
        version = Version(chapter.Version)
    };

    private static object ChapterDetail(Chapter chapter, Dictionary<EntityKey, ConnectedLore.Entry> entities, string? coverImageUrl = null) => new
    {
        chapter.Id, chapter.StoryId, chapter.Title, chapter.OrderIndex, chapter.Summary, chapter.WordCount, chapter.Status,
        coverImageUrl,
        contentJson = ConnectedLore.ReadJson(chapter.ContentJson),
        povCharacterId = chapter.PovCharacterId, placeId = chapter.PlaceId, timelineEventId = chapter.TimelineEventId,
        pov = chapter.PovCharacterId is { } pov ? entities.GetValueOrDefault(new(WorldEntityType.Character, pov)) : null,
        place = chapter.PlaceId is { } place ? entities.GetValueOrDefault(new(WorldEntityType.Place, place)) : null,
        timelineEvent = chapter.TimelineEventId is { } ev ? entities.GetValueOrDefault(new(WorldEntityType.Event, ev)) : null,
        version = Version(chapter.Version)
    };

    private static IEnumerable<EntityKey> ChapterKeys(Chapter chapter)
    {
        if (chapter.PovCharacterId is { } pov) yield return new(WorldEntityType.Character, pov);
        if (chapter.PlaceId is { } place) yield return new(WorldEntityType.Place, place);
        if (chapter.TimelineEventId is { } ev) yield return new(WorldEntityType.Event, ev);
    }

    private static async Task<Dictionary<Guid, string>> CoverUrls(AfsanDbContext db, Guid worldId,
        IEnumerable<Guid> chapterIds, CancellationToken ct)
    {
        var ids = chapterIds.Distinct().ToArray();
        if (ids.Length == 0) return [];
        return await db.ChapterImages.AsNoTracking()
            .Where(x => x.WorldId == worldId && x.IsActive && x.IsCover && ids.Contains(x.ChapterId))
            .GroupBy(x => x.ChapterId)
            .Select(g => new { ChapterId = g.Key, Url = g.OrderByDescending(x => x.CreatedAtUtc).Select(x => x.ImageUrl).First() })
            .ToDictionaryAsync(x => x.ChapterId, x => x.Url, ct);
    }

    private static void ApplyStory(Story story, StoryWrite input)
    {
        story.Title = input.Title!.Trim();
        story.Synopsis = string.IsNullOrWhiteSpace(input.Synopsis) ? null : input.Synopsis.Trim();
        story.CoverUrl = string.IsNullOrWhiteSpace(input.CoverUrl) ? null : input.CoverUrl.Trim();
        story.Status = string.IsNullOrWhiteSpace(input.Status) ? "draft" : input.Status.Trim();
    }

    private static void ApplyChapter(Chapter chapter, ChapterWrite input)
    {
        chapter.Title = input.Title!.Trim();
        chapter.Summary = string.IsNullOrWhiteSpace(input.Summary) ? null : input.Summary.Trim();
        chapter.PovCharacterId = input.PovCharacterId;
        chapter.PlaceId = input.PlaceId;
        chapter.TimelineEventId = input.TimelineEventId;
        chapter.Status = string.IsNullOrWhiteSpace(input.Status) ? "outline" : input.Status.Trim();
    }

    private static bool ValidStory(StoryWrite input) =>
        !string.IsNullOrWhiteSpace(input.Title) && input.Title.Trim().Length <= 200 &&
        input.Synopsis?.Trim().Length is not > 1000 &&
        input.CoverUrl?.Trim().Length is not > 500 &&
        (input.Status is null or "" || StoryStatuses.Contains(input.Status.Trim()));

    private static bool ValidChapter(ChapterWrite input) =>
        !string.IsNullOrWhiteSpace(input.Title) && input.Title.Trim().Length <= 200 &&
        input.Summary?.Trim().Length is not > 500 &&
        (input.Status is null or "" || ChapterStatuses.Contains(input.Status.Trim()));

    private static async Task<bool> CanUseLinks(AfsanDbContext db, Guid worldId, ChapterWrite input, CancellationToken ct)
    {
        if (input.PovCharacterId is { } character &&
            !await db.Characters.AnyAsync(c => c.Id == character && c.WorldId == worldId, ct)) return false;
        if (input.PlaceId is { } place &&
            !await db.Places.AnyAsync(p => p.Id == place && p.WorldId == worldId, ct)) return false;
        if (input.TimelineEventId is { } ev &&
            !await db.WorldEvents.AnyAsync(e => e.Id == ev && e.WorldId == worldId && e.IsActive, ct)) return false;
        return true;
    }

    private static async Task<IResult> WritingToday(Guid worldId, ClaimsPrincipal user, AfsanDbContext db,
        CancellationToken ct)
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var log = await db.WritingLogs.AsNoTracking()
            .SingleOrDefaultAsync(l => l.WorldId == worldId && l.Date == today, ct);
        return Results.Ok(new
        {
            date = today,
            wordsAdded = log?.WordsAdded ?? 0,
            totalWordCount = log?.TotalWordCount ?? 0
        });
    }

    private static Task<IResult> CreateWritingSprint(Guid worldId, WritingSprintWrite input, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        if (input.FocusMinutes < 1)
            return Results.BadRequest(new { message = "مدت تمرکز باید حداقل یک دقیقه باشد." });
        if (input.TargetMinutes < 1 || input.WordsWritten < 0)
            return Results.BadRequest(new { message = "اطلاعات نشست تمرکز نامعتبر است." });
        if (input.EndedAtUtc < input.StartedAtUtc)
            return Results.BadRequest(new { message = "زمان پایان نشست نامعتبر است." });

        if (input.StoryId is { } storyId &&
            !await ActiveStories(db, worldId).AnyAsync(s => s.Id == storyId, ct))
            return Results.BadRequest(new { message = "داستان در این جهان یافت نشد." });
        if (input.ChapterId is { } chapterId)
        {
            var chapterOk = input.StoryId is { } sid
                ? await ActiveChapters(db, worldId, sid).AnyAsync(c => c.Id == chapterId, ct)
                : await db.Chapters.AnyAsync(c => c.Id == chapterId && c.WorldId == worldId && c.IsActive, ct);
            if (!chapterOk) return Results.BadRequest(new { message = "فصل در این جهان یافت نشد." });
        }

        var session = new WritingSprintSession
        {
            Id = Guid.NewGuid(),
            WorldId = worldId,
            StoryId = input.StoryId,
            ChapterId = input.ChapterId,
            StartedAtUtc = DateTime.SpecifyKind(input.StartedAtUtc, DateTimeKind.Utc),
            EndedAtUtc = DateTime.SpecifyKind(input.EndedAtUtc, DateTimeKind.Utc),
            FocusMinutes = input.FocusMinutes,
            TargetMinutes = input.TargetMinutes,
            WordsWritten = input.WordsWritten,
            Completed = input.Completed,
            IsActive = true,
        };
        db.WritingSprintSessions.Add(session);

        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var log = await db.WritingLogs.SingleOrDefaultAsync(l => l.WorldId == worldId && l.Date == today, ct);
        if (log is null)
        {
            var total = await db.Chapters.Where(c => c.WorldId == worldId && c.IsActive && c.Story!.IsActive)
                .SumAsync(c => (int?)c.WordCount, ct) ?? 0;
            log = new WritingLog
            {
                Id = Guid.NewGuid(),
                WorldId = worldId,
                Date = today,
                WordsAdded = 0,
                TotalWordCount = total,
                FocusMinutes = input.FocusMinutes,
                SprintsCompleted = input.Completed ? 1 : 0,
            };
            db.WritingLogs.Add(log);
        }
        else
        {
            log.FocusMinutes += input.FocusMinutes;
            if (input.Completed) log.SprintsCompleted += 1;
        }

        await db.SaveChangesAsync(ct);
        return Results.Ok(new
        {
            id = session.Id,
            todayFocusMinutes = log.FocusMinutes,
            todaySprintsCompleted = log.SprintsCompleted,
        });
    }, ct);

    private static async Task<IResult> WritingHeatmap(Guid worldId, ClaimsPrincipal user, AfsanDbContext db,
        CancellationToken ct, int days = 365)
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        days = Math.Clamp(days, 1, 366);
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var since = today.AddDays(-(days - 1));
        var logs = await db.WritingLogs.AsNoTracking()
            .Where(l => l.WorldId == worldId && l.Date >= since && l.Date <= today)
            .OrderBy(l => l.Date)
            .Select(l => new { l.Date, l.WordsAdded, l.FocusMinutes, l.SprintsCompleted })
            .ToListAsync(ct);

        var byDate = logs.ToDictionary(l => l.Date);
        var dayRows = new List<object>(days);
        var activeFlags = new bool[days];
        var totalWords = 0;
        var totalFocus = 0;
        var totalSprints = 0;
        var activeDaysCount = 0;

        for (var i = 0; i < days; i++)
        {
            var date = since.AddDays(i);
            byDate.TryGetValue(date, out var row);
            var words = row?.WordsAdded ?? 0;
            var focus = row?.FocusMinutes ?? 0;
            var sprints = row?.SprintsCompleted ?? 0;
            var active = words > 0 || focus > 0;
            activeFlags[i] = active;
            if (active) activeDaysCount++;
            totalWords += words;
            totalFocus += focus;
            totalSprints += sprints;
            dayRows.Add(new { date, wordsAdded = words, focusMinutes = focus, sprintsCompleted = sprints });
        }

        var currentStreak = 0;
        for (var i = days - 1; i >= 0; i--)
        {
            if (!activeFlags[i]) break;
            currentStreak++;
        }
        var longestStreak = 0;
        var run = 0;
        for (var i = 0; i < days; i++)
        {
            if (activeFlags[i]) { run++; if (run > longestStreak) longestStreak = run; }
            else run = 0;
        }

        return Results.Ok(new
        {
            days = dayRows,
            summary = new
            {
                totalWords,
                totalFocusMinutes = totalFocus,
                totalSprints,
                currentStreakDays = currentStreak,
                longestStreakDays = longestStreak,
                activeDaysCount,
            },
        });
    }

    private static async Task TrackWriting(AfsanDbContext db, Guid worldId, int previousWords, int nextWords,
        CancellationToken ct)
    {
        var added = Math.Max(0, nextWords - previousWords);
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var total = await db.Chapters.Where(c => c.WorldId == worldId && c.IsActive && c.Story!.IsActive)
            .SumAsync(c => (int?)c.WordCount, ct) ?? 0;
        // Include the in-memory delta for the chapter being saved before SaveChanges.
        total += nextWords - previousWords;
        var log = await db.WritingLogs.SingleOrDefaultAsync(l => l.WorldId == worldId && l.Date == today, ct);
        if (log is null)
        {
            db.WritingLogs.Add(new WritingLog
            {
                Id = Guid.NewGuid(), WorldId = worldId, Date = today, WordsAdded = added, TotalWordCount = total
            });
            return;
        }
        log.WordsAdded += added;
        log.TotalWordCount = total;
    }

    private static IResult InvalidStory() => Results.BadRequest(new { message = "عنوان یا وضعیت داستان نامعتبر است." });
    private static IResult InvalidChapter() => Results.BadRequest(new { message = "عنوان یا وضعیت فصل نامعتبر است." });
    private static IResult InvalidLinks() => Results.BadRequest(new { message = "شخصیت، مکان یا رویداد باید در همین جهان باشند." });
}
