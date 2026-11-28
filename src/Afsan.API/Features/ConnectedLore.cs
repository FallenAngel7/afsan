using System.Text.Json;
using System.Text.Json.Serialization;
using Afsan.Application.Lore;
using Afsan.Domain.Entities;
using Afsan.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Afsan.API.Features;

internal static class ConnectedLore
{
    internal sealed class Entry
    {
        public Guid Id { get; init; }
        public WorldEntityType Type { get; init; }
        public string Name { get; init; } = "";
        public string? Subtitle { get; init; }
        public string? AvatarUrl { get; init; }
        public Guid? ParentId { get; init; }
        public string? CustomTypeName { get; init; }
        public string? Icon { get; init; }
        [JsonIgnore]
        public string? Summary { get; init; }
    }

    internal static async Task<List<Entry>> Catalog(AfsanDbContext db, Guid world, WorldEntityType type,
        Guid[]? ids, string term, CancellationToken ct)
    {
        var places = db.Places.AsNoTracking().Where(x => x.WorldId == world);
        var characters = db.Characters.AsNoTracking().Where(x => x.WorldId == world);
        var factions = db.Factions.AsNoTracking().Where(x => x.WorldId == world);
        var maps = db.Maps.AsNoTracking().Where(x => x.WorldId == world && !x.IsTemplate);
        var events = db.WorldEvents.AsNoTracking().Where(x => x.WorldId == world && x.IsActive);
        var chapters = db.Chapters.AsNoTracking().Where(x => x.WorldId == world && x.IsActive && x.Story!.IsActive);
        var stories = db.Stories.AsNoTracking().Where(x => x.WorldId == world && x.IsActive);
        var customs = db.CustomEntities.AsNoTracking().Where(x => x.WorldId == world && x.IsActive && x.CustomEntityType!.IsActive);
        var boards = db.LoreBoards.AsNoTracking().Where(x => x.WorldId == world && x.IsActive);
        IQueryable<Entry> entries = type switch
        {
            WorldEntityType.Place => places.Where(x => term == "" || x.Name.Replace("ي", "ی").Replace("ك", "ک").Contains(term)
                || x.Aliases.Any(a => a.Replace("ي", "ی").Replace("ك", "ک").Contains(term)))
                .Select(x => new Entry { Id = x.Id, Type = type, Name = x.Name, Subtitle = x.Kind, AvatarUrl = x.AvatarUrl, Summary = x.Summary }),
            WorldEntityType.Character => characters.Where(x => term == "" || x.Name.Replace("ي", "ی").Replace("ك", "ک").Contains(term)
                || x.Aliases.Any(a => a.Replace("ي", "ی").Replace("ك", "ک").Contains(term)))
                .Select(x => new Entry { Id = x.Id, Type = type, Name = x.Name, Subtitle = x.Subtitle, AvatarUrl = x.AvatarUrl, Summary = x.Summary }),
            WorldEntityType.Group => factions.Where(x => term == "" || x.Name.Replace("ي", "ی").Replace("ك", "ک").Contains(term)
                || x.Aliases.Any(a => a.Replace("ي", "ی").Replace("ك", "ک").Contains(term)))
                .Select(x => new Entry { Id = x.Id, Type = type, Name = x.Name, Subtitle = x.Subtitle, AvatarUrl = x.AvatarUrl, Summary = x.Summary }),
            WorldEntityType.Map => maps.Where(x => term == "" || x.Title.Replace("ي", "ی").Replace("ك", "ک").Contains(term))
                .Select(x => new Entry { Id = x.Id, Type = type, Name = x.Title }),
            WorldEntityType.Event => events.Where(x => term == "" || x.Title.Replace("ي", "ی").Replace("ك", "ک").Contains(term))
                .Select(x => new Entry { Id = x.Id, Type = type, Name = x.Title, Subtitle = x.DateLabel ?? x.Era, Summary = x.Summary }),
            WorldEntityType.Chapter => chapters.Where(x => term == "" || x.Title.Replace("ي", "ی").Replace("ك", "ک").Contains(term))
                .Select(x => new Entry
                {
                    Id = x.Id, Type = type, Name = x.Title, Subtitle = x.Story!.Title, Summary = x.Summary, ParentId = x.StoryId
                }),
            WorldEntityType.Story => stories.Where(x => term == "" || x.Title.Replace("ي", "ی").Replace("ك", "ک").Contains(term))
                .Select(x => new Entry { Id = x.Id, Type = type, Name = x.Title, Subtitle = x.Synopsis, AvatarUrl = x.CoverUrl }),
            WorldEntityType.CustomEntity => customs.Where(x => term == "" || x.Name.Replace("ي", "ی").Replace("ك", "ک").Contains(term))
                .Select(x => new Entry
                {
                    Id = x.Id, Type = type, Name = x.Name, Subtitle = x.Subtitle, AvatarUrl = x.AvatarUrl, Summary = x.Summary,
                    ParentId = x.CustomEntityTypeId, CustomTypeName = x.CustomEntityType!.Name, Icon = x.CustomEntityType.Icon
                }),
            WorldEntityType.LoreBoard => boards.Where(x => term == "" || x.Title.Replace("ي", "ی").Replace("ك", "ک").Contains(term))
                .Select(x => new Entry { Id = x.Id, Type = type, Name = x.Title, Subtitle = x.Description }),
            _ => throw new ArgumentOutOfRangeException(nameof(type))
        };
        return ids is null
            ? await entries.OrderBy(x => x.Name).ThenBy(x => x.Id).Take(24).ToListAsync(ct)
            : await entries.Where(x => ids.Contains(x.Id)).ToListAsync(ct);
    }

    internal static async Task<Dictionary<EntityKey, Entry>> Resolve(AfsanDbContext db, Guid world,
        IEnumerable<EntityKey> keys, CancellationToken ct)
    {
        var result = new Dictionary<EntityKey, Entry>();
        foreach (var group in keys.Distinct().GroupBy(key => key.Type))
            foreach (var entry in await Catalog(db, world, group.Key, group.Select(key => key.Id).ToArray(), "", ct))
                result.Add(new(entry.Type, entry.Id), entry);
        return result;
    }

    internal static IQueryable<EntityRelation> Relations(AfsanDbContext db, Guid world, EntityKey key) =>
        db.EntityRelations.Where(r => r.WorldId == world && r.IsActive &&
            (r.SourceType == key.Type && r.SourceId == key.Id || r.TargetType == key.Type && r.TargetId == key.Id));

    internal static IQueryable<EntityMention> Mentions(AfsanDbContext db, Guid world, EntityKey key) =>
        db.EntityMentions.Where(r => r.WorldId == world &&
            (r.SourceType == key.Type && r.SourceId == key.Id || r.TargetType == key.Type && r.TargetId == key.Id));

    internal static async Task RemoveConnections(AfsanDbContext db, Guid world, EntityKey key, CancellationToken ct)
    {
        await Relations(db, world, key).ExecuteUpdateAsync(setters => setters.SetProperty(x => x.IsActive, false), ct);
        await Mentions(db, world, key).ExecuteDeleteAsync(ct);
    }

    internal static async Task<(object Relations, object MentionedIn)> ReadLinks(AfsanDbContext db, Guid world, EntityKey key, CancellationToken ct)
    {
        var relations = await Relations(db, world, key).AsNoTracking().OrderBy(x => x.Label).ThenBy(x => x.Id).ToListAsync(ct);
        var backlinks = await db.EntityMentions.AsNoTracking().Where(x => x.WorldId == world && x.TargetType == key.Type && x.TargetId == key.Id)
            .OrderBy(x => x.SourceType).ThenBy(x => x.SourceId).ToListAsync(ct);
        var keys = relations.SelectMany(x => new[] { new EntityKey(x.SourceType, x.SourceId), new EntityKey(x.TargetType, x.TargetId) })
            .Concat(backlinks.Select(x => new EntityKey(x.SourceType, x.SourceId)));
        var entities = await Resolve(db, world, keys, ct);
        var edges = relations.Select(x => new
        {
            x.Id, x.Label, x.RelationType, x.IsBidirectional, x.Notes,
            x.StylePreset, x.Color, x.StartSortOrder, x.EndSortOrder,
            source = entities.GetValueOrDefault(new(x.SourceType, x.SourceId)),
            target = entities.GetValueOrDefault(new(x.TargetType, x.TargetId))
        }).Where(x => x.source is not null && x.target is not null);
        var mentions = backlinks.Select(x => new { source = entities.GetValueOrDefault(new(x.SourceType, x.SourceId)), x.Snippet })
            .Where(x => x.source is not null);
        return (edges, mentions);
    }

    internal static JsonElement? ReadJson(string? raw) => raw is null ? null : JsonSerializer.Deserialize<JsonElement>(raw);

    internal static async Task<(bool Ok, string? Text)> ApplyContent(AfsanDbContext db, Guid world, EntityKey key,
        string? currentContentJson, JsonElement? content, CancellationToken ct)
    {
        if (content is not { } value) return (true, null);
        if (!LoreDocument.TryRead(value, out var document)) return (false, null);
        var available = await Resolve(db, world, document.Mentions.Keys, ct);
        var missing = document.Mentions.Keys.Where(item => !available.ContainsKey(item)).ToArray();
        if (missing.Length > 0 && (ReadJson(currentContentJson) is not { } old ||
            !LoreDocument.TryRead(old, out var previous) || missing.Any(item => !previous.Mentions.ContainsKey(item))))
            return (false, null);

        await db.EntityMentions.Where(x => x.WorldId == world && x.SourceType == key.Type && x.SourceId == key.Id)
            .ExecuteDeleteAsync(ct);
        db.EntityMentions.AddRange(document.Mentions.Where(item => available.ContainsKey(item.Key)).Select(item => new EntityMention
        {
            Id = Guid.NewGuid(), WorldId = world, SourceType = key.Type, SourceId = key.Id,
            TargetType = item.Key.Type, TargetId = item.Key.Id, Snippet = item.Value
        }));
        return (true, document.Text);
    }

    internal static int WordCount(string? text) =>
        string.IsNullOrWhiteSpace(text) ? 0 : text.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries).Length;

    internal static async Task<bool> Apply(AfsanDbContext db, Guid world, EntityKey key, ILoreContent entry,
        string? summary, JsonElement? content, JsonElement? attributes, CancellationToken ct)
    {
        if (summary?.Trim().Length is > 500 || attributes is { } fields && !LoreDocument.ValidAttributes(fields)) return false;
        if (content is { } value)
        {
            var synced = await ApplyContent(db, world, key, entry.ContentJson, value, ct);
            if (!synced.Ok) return false;
            entry.ContentJson = value.GetRawText();
            var plain = synced.Text ?? "";
            var limit = Math.Min(plain.Length, 16000);
            if (limit < plain.Length && char.IsLowSurrogate(plain[limit])) limit--;
            entry.Notes = plain[..limit];
        }
        if (attributes is { } data) entry.AttributesJson = data.GetRawText();
        if (summary is not null) entry.Summary = summary.Trim();
        return true;
    }

    internal sealed record Appearance(string Kind, Guid Id, string Title, Guid? StoryId, string? DateLabel, string? Status, string? Era);

    internal static async Task<object> Appearances(AfsanDbContext db, Guid world, EntityKey key, CancellationToken ct)
    {
        var mentionedEventIds = db.EntityMentions.AsNoTracking()
            .Where(m => m.WorldId == world && m.TargetType == key.Type && m.TargetId == key.Id && m.SourceType == WorldEntityType.Event)
            .Select(m => m.SourceId);
        var mentionedChapterIds = db.EntityMentions.AsNoTracking()
            .Where(m => m.WorldId == world && m.TargetType == key.Type && m.TargetId == key.Id && m.SourceType == WorldEntityType.Chapter)
            .Select(m => m.SourceId);

        var events = db.WorldEvents.AsNoTracking().Where(e => e.WorldId == world && e.IsActive);
        var eventQuery = key.Type switch
        {
            WorldEntityType.Place => events.Where(e => e.PlaceId == key.Id || mentionedEventIds.Contains(e.Id)),
            WorldEntityType.Character or WorldEntityType.Group => events.Where(e =>
                mentionedEventIds.Contains(e.Id) ||
                db.WorldEventParticipants.Any(p => p.EventId == e.Id && p.IsActive && p.EntityType == key.Type && p.EntityId == key.Id)),
            WorldEntityType.CustomEntity => events.Where(e => mentionedEventIds.Contains(e.Id)),
            _ => events.Where(_ => false)
        };
        var eventRows = await eventQuery.OrderBy(e => e.SortOrder).ThenBy(e => e.Id)
            .Select(e => new Appearance("event", e.Id, e.Title, null, e.DateLabel, null, e.Era)).Take(40).ToListAsync(ct);

        var chapters = db.Chapters.AsNoTracking().Where(c => c.WorldId == world && c.IsActive && c.Story!.IsActive);
        var chapterQuery = key.Type switch
        {
            WorldEntityType.Place => chapters.Where(c => c.PlaceId == key.Id || mentionedChapterIds.Contains(c.Id)),
            WorldEntityType.Character => chapters.Where(c => c.PovCharacterId == key.Id || mentionedChapterIds.Contains(c.Id)),
            WorldEntityType.Group or WorldEntityType.CustomEntity => chapters.Where(c => mentionedChapterIds.Contains(c.Id)),
            _ => chapters.Where(_ => false)
        };
        var chapterRows = await chapterQuery.OrderBy(c => c.Story!.Title).ThenBy(c => c.OrderIndex).ThenBy(c => c.Id)
            .Select(c => new Appearance("chapter", c.Id, c.Title, c.StoryId, null, c.Status, null)).Take(40).ToListAsync(ct);

        return eventRows.Concat(chapterRows).ToList();
    }

    internal static IResult Invalid() => Results.BadRequest(new { message = "خلاصه، متن داستان، ارجاع‌ها یا ویژگی‌ها نامعتبرند." });
}
