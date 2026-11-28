using Afsan.Application.Lore;
using Afsan.Domain.Entities;
using Afsan.Infrastructure.Persistence;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using static Afsan.API.Features.ShareLinkEndpoints;

namespace Afsan.API.Features;

public static class PublicReaderEndpoints
{
    public readonly record struct ReaderLimits(Guid? ReaderStoryId, int? ReaderMaxChapter, double? ReaderMaxSortOrder);
    private sealed record Entry(WorldEntityType Type, Guid Id, string Name, Guid? ParentId = null)
    {
        internal EntityKey Key => new(Type, Id);
    }
    private sealed record ChapterCard(Guid Id, Guid StoryId, string Title, int OrderIndex, Guid? EventId);
    private sealed record StoryCard(Guid Id, string Title);
    private sealed record Visibility(WorldShareLink Link, Sections Sections, bool Shielded, StoryCard[] Stories,
        ChapterCard[] Chapters, List<PublicationCatalog.Record> Lore, Dictionary<EntityKey, Entry> Entries)
    {
        internal string? Name(EntityKey key) => Entries.GetValueOrDefault(key)?.Name;
        internal Guid World => Link.WorldId;
    }

    public static Task<IResult> Overview(string slug, [AsParameters] ReaderLimits limits, HttpContext http,
        AfsanDbContext db, IDataProtectionProvider protection, CancellationToken ct) =>
        Read(slug, limits, http, db, protection, ct, async view =>
        {
            var title = await db.Worlds.AsNoTracking().Where(x => x.Id == view.World).Select(x => x.Name).SingleAsync(ct);
            return Results.Ok(new
            {
                worldTitle = title, view.Link.Title, allowedSections = view.Sections,
                maxStoryId = view.Sections.Stories ? view.Link.MaxStoryId : null,
                maxChapterOrder = view.Sections.Stories ? view.Link.MaxChapterOrder : null,
                maps = view.Entries.Values.Where(x => x.Type == WorldEntityType.Map),
                entities = view.Lore.Where(x => x.Type != WorldEntityType.Event).Select(x => view.Entries[x.Key]),
                stories = view.Stories.Select(story => new { story.Id, story.Title,
                    chapters = view.Chapters.Where(x => x.StoryId == story.Id).Select(x => new { x.Id, x.Title, x.OrderIndex }) }),
                timeline = view.Lore.Where(x => x.Type == WorldEntityType.Event)
                    .Select(x => new { x.Id, x.Name, x.DateLabel, x.Era, x.SortOrder })
            });
        });

    public static Task<IResult> Entity(string slug, int type, Guid id, [AsParameters] ReaderLimits limits, HttpContext http,
        AfsanDbContext db, IDataProtectionProvider protection, CancellationToken ct) =>
        Read(slug, limits, http, db, protection, ct, async view =>
        {
            var key = new EntityKey((WorldEntityType)type, id);
            if (!view.Entries.TryGetValue(key, out var entry)) return Results.NotFound();
            if (entry.Type == WorldEntityType.Map)
            {
                var map = await db.Maps.AsNoTracking().SingleOrDefaultAsync(x => x.Id == id && x.WorldId == view.World && !x.IsTemplate, ct);
                if (map is null) return Results.NotFound();
                var links = view.Sections.Places ? await db.PlaceMapLinks.AsNoTracking().Where(x => x.MapId == id).ToListAsync(ct) : [];
                var places = view.Entries.Values.Where(x => x.Type == WorldEntityType.Place).ToDictionary(x => x.Id, x => x.Name);
                return Results.Ok(PublicMapProjection.Project(map, links, places));
            }
            if (!PublicationCatalog.LoreTypes.Contains(entry.Type)) return Results.NotFound();
            var lore = (await PublicationCatalog.Read(db, view.World, entry.Type, !view.Shielded, id, ct)).SingleOrDefault();
            if (lore is null) return Results.NotFound();
            var relations = await ConnectedLore.Relations(db, view.World, key).AsNoTracking().ToListAsync(ct);
            var mentions = await db.EntityMentions.AsNoTracking()
                .Where(x => x.WorldId == view.World && x.TargetType == key.Type && x.TargetId == key.Id)
                .Select(x => new EntityKey(x.SourceType, x.SourceId)).ToListAsync(ct);
            return Results.Ok(new
            {
                lore.Id, lore.Name, lore.Type, lore.DateLabel, lore.Era, lore.Summary,
                contentJson = TipTapToHtmlAndMarkdownService.Read(lore.Content, view.Name, redactMissing: true),
                relations = relations.Select(x => new
                {
                    source = view.Entries.GetValueOrDefault(new(x.SourceType, x.SourceId)),
                    target = view.Entries.GetValueOrDefault(new(x.TargetType, x.TargetId)),
                    label = view.Shielded ? null : x.Label, x.IsBidirectional
                }).Where(x => x.source is not null && x.target is not null),
                mentionedIn = mentions.Distinct().Where(view.Entries.ContainsKey).Select(key => view.Entries[key])
            });
        });

    public static Task<IResult> Chapter(string slug, Guid storyId, Guid chapterId, [AsParameters] ReaderLimits limits,
        HttpContext http, AfsanDbContext db, IDataProtectionProvider protection, CancellationToken ct) =>
        Read(slug, limits, http, db, protection, ct, async view =>
        {
            var chapter = view.Chapters.FirstOrDefault(x => x.Id == chapterId && x.StoryId == storyId);
            if (chapter is null) return Results.NotFound();
            var body = await db.Chapters.AsNoTracking().Where(x => x.Id == chapterId && x.StoryId == storyId &&
                x.WorldId == view.World && x.IsActive && x.Status == "final").Select(x => x.ContentJson).SingleOrDefaultAsync(ct);
            return Results.Ok(new { chapter.Id, chapter.StoryId, chapter.Title, chapter.OrderIndex,
                contentJson = TipTapToHtmlAndMarkdownService.Read(body, view.Name, redactMissing: true) });
        });

    private static Task<IResult> Read(string slug, ReaderLimits limits, HttpContext http, AfsanDbContext db,
        IDataProtectionProvider protection, CancellationToken ct, Func<Visibility, Task<IResult>> respond) =>
        WorldEndpoints.InTransaction(db, async () =>
        {
            var link = await ReadLink(db, slug, ct);
            if (link is null) return Results.NotFound();
            if (!HasAccess(link, http, protection)) return Locked();
            if (limits.ReaderMaxChapter is < -1 || limits.ReaderMaxSortOrder is double sort && !double.IsFinite(sort) ||
                limits.ReaderMaxChapter.HasValue && !limits.ReaderStoryId.HasValue && !link.MaxStoryId.HasValue)
                return Results.BadRequest(new { message = "محدودهٔ سپر اسپویلر نامعتبر است." });
            if (link.MaxStoryId.HasValue && limits.ReaderStoryId.HasValue && link.MaxStoryId != limits.ReaderStoryId)
                return Results.NotFound();
            return await respond(await Build(db, link, limits, ct));
        }, ct);

    private static async Task<Visibility> Build(AfsanDbContext db, WorldShareLink link, ReaderLimits limits, CancellationToken ct)
    {
        var world = link.WorldId;
        var sections = ReadSections(link);
        var storyId = link.MaxStoryId ?? limits.ReaderStoryId;
        var order = Stricter(link.MaxChapterOrder, limits.ReaderMaxChapter);
        var sort = Stricter(link.MaxTimelineSortOrder, limits.ReaderMaxSortOrder);
        var shielded = storyId.HasValue || order.HasValue || sort.HasValue;
        var stories = await db.Stories.AsNoTracking().Where(x => x.WorldId == world && x.IsActive &&
            (!storyId.HasValue || x.Id == storyId)).OrderBy(x => x.Title).ThenBy(x => x.Id)
            .Select(x => new StoryCard(x.Id, x.Title)).ToArrayAsync(ct);
        var storyIds = stories.Select(x => x.Id).ToArray();
        var candidates = sections.Stories || order.HasValue ?
            await db.Chapters.AsNoTracking().Where(x => x.WorldId == world && x.IsActive && x.Status == "final" &&
                    storyIds.Contains(x.StoryId) && (!order.HasValue || x.OrderIndex <= order))
                .OrderBy(x => x.OrderIndex).ThenBy(x => x.Id)
                .Select(x => new ChapterCard(x.Id, x.StoryId, x.Title, x.OrderIndex, x.TimelineEventId)).ToArrayAsync(ct) : [];
        var anchors = candidates.Where(x => x.EventId.HasValue).Select(x => x.EventId!.Value).Distinct().ToArray();
        var dates = await db.WorldEvents.AsNoTracking().Where(x => x.WorldId == world && x.IsActive && anchors.Contains(x.Id))
            .ToDictionaryAsync(x => x.Id, x => x.SortOrder, ct);
        if (order.HasValue)
        {
            var lastKnownDate = dates.Count == 0 ? double.NegativeInfinity : dates.Values.Max();
            sort = Stricter(sort, lastKnownDate);
        }
        // A deleted or otherwise unavailable story fence must not expose an unrestricted timeline.
        if (storyId.HasValue && stories.Length == 0) sort = double.NegativeInfinity;
        var chapters = sections.Stories ? candidates.Where(x => !sort.HasValue || x.EventId is not Guid id ||
            dates.TryGetValue(id, out var date) && date <= sort.Value).ToArray() : [];
        stories = sections.Stories ? stories.Where(x => chapters.Any(c => c.StoryId == x.Id)).ToArray() : [];

        var lore = new List<PublicationCatalog.Record>();
        foreach (var type in PublicationCatalog.LoreTypes.Where(sections.Allows))
        {
            if (type == WorldEntityType.Event && double.IsNegativeInfinity(sort ?? 0)) continue;
            var rows = await PublicationCatalog.Read(db, world, type, false, null, ct);
            lore.AddRange(type == WorldEntityType.Event && sort.HasValue ? rows.Where(x => x.SortOrder <= sort.Value) : rows);
        }

        var maps = sections.Maps ? await db.Maps.AsNoTracking().Where(x => x.WorldId == world && !x.IsTemplate)
            .OrderBy(x => x.Title).ThenBy(x => x.Id).Select(x => new Entry(WorldEntityType.Map, x.Id, x.Title, null)).ToArrayAsync(ct) : [];
        var entries = lore.Select(x => new Entry(x.Type, x.Id, x.Name)).Concat(maps)
            .Concat(stories.Select(x => new Entry(WorldEntityType.Story, x.Id, x.Title)))
            .Concat(chapters.Select(x => new Entry(WorldEntityType.Chapter, x.Id, x.Title, x.StoryId)))
            .ToDictionary(x => x.Key);
        return new(link, sections, shielded, stories, chapters, lore, entries);
    }

    private static T? Stricter<T>(T? left, T? right) where T : struct, IComparable<T> =>
        !left.HasValue ? right : right.HasValue && right.Value.CompareTo(left.Value) < 0 ? right : left;
}
