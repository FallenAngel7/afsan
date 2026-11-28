using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.RegularExpressions;
using Afsan.Application.Lore;
using Afsan.Domain.Entities;
using Afsan.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Afsan.Infrastructure.Lore;

public sealed partial class WorldContextBuilder(AfsanDbContext db, AiSettings settings) : IWorldContextBuilder
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping
    };

    public async Task<WorldCanonContext> BuildAsync(Guid worldId, string query, Chapter? chapter, CancellationToken cancellationToken)
    {
        var entries = await ReadCatalogAsync(db, worldId, cancellationToken);
        entries.AddRange(await db.Maps.AsNoTracking().Where(x => x.WorldId == worldId && !x.IsTemplate)
            .Select(x => new CanonEntry(WorldEntityType.Map, x.Id, x.Title, null, null, null, null, null, null, null))
            .ToListAsync(cancellationToken));
        entries.AddRange(await db.Stories.AsNoTracking().Where(x => x.WorldId == worldId && x.IsActive)
            .Select(x => new CanonEntry(WorldEntityType.Story, x.Id, x.Title, x.Synopsis, null, null, null, null, null, null))
            .ToListAsync(cancellationToken));
        var currentChapter = chapter?.Id;
        entries.AddRange(await db.Chapters.AsNoTracking()
            .Where(x => x.WorldId == worldId && x.IsActive && x.Story!.IsActive && x.Id != currentChapter)
            .Select(x => new CanonEntry(WorldEntityType.Chapter, x.Id, x.Title, x.Summary, null, x.StoryId, null, null, null, null))
            .ToListAsync(cancellationToken));
        entries.AddRange(await db.LoreBoards.AsNoTracking().Where(x => x.WorldId == worldId && x.IsActive)
            .Select(x => new CanonEntry(WorldEntityType.LoreBoard, x.Id, x.Title, x.Description, null, null, null, null, null, null))
            .ToListAsync(cancellationToken));
        var byKey = entries.ToDictionary(x => x.Key);
        var exact = new HashSet<EntityKey>();
        if (chapter is not null)
        {
            exact.UnionWith(await db.EntityMentions.AsNoTracking()
                .Where(x => x.WorldId == worldId && x.SourceType == WorldEntityType.Chapter && x.SourceId == chapter.Id)
                .Select(x => new EntityKey(x.TargetType, x.TargetId)).ToListAsync(cancellationToken));
            Add(WorldEntityType.Character, chapter.PovCharacterId);
            Add(WorldEntityType.Place, chapter.PlaceId);
            Add(WorldEntityType.Event, chapter.TimelineEventId);
        }

        var normalized = Normalize(query);
        var terms = normalized.Split(' ', StringSplitOptions.RemoveEmptyEntries)
            .Where(x => x.Length >= 3).Distinct().Take(200).ToHashSet();
        var ranked = entries.Where(x => x.Type != WorldEntityType.Event)
            .Select(x => (Entry: x, Score: exact.Contains(x.Key) ? 100 : Relevance(x, normalized, terms)))
            .OrderByDescending(x => x.Score).ThenBy(x => x.Entry.Type)
            .ThenBy(x => x.Entry.Name, StringComparer.Ordinal).ThenBy(x => x.Entry.Id).ToArray();
        var seeds = ranked.Where(x => x.Score > 0).Take(30).Select(x => x.Entry).ToList();
        if (seeds.Count == 0 && chapter is null)
            seeds.AddRange(ranked.GroupBy(x => x.Entry.Type).SelectMany(x => x.Take(5)).Select(x => x.Entry));
        var seedIds = seeds.Select(x => x.Id).Concat(exact.Select(x => x.Id)).Distinct().ToArray();
        var seedKeys = seeds.Select(x => x.Key).Concat(exact).ToHashSet();

        var relations = await db.EntityRelations.AsNoTracking().Where(x => x.WorldId == worldId && x.IsActive &&
                (seedIds.Contains(x.SourceId) || seedIds.Contains(x.TargetId)))
            .OrderBy(x => x.Label).ThenBy(x => x.Id).Take(180).ToListAsync(cancellationToken);
        var edges = relations.Select(x => (Row: x, Source: new EntityKey(x.SourceType, x.SourceId),
                Target: new EntityKey(x.TargetType, x.TargetId)))
            .Where(x => (seedKeys.Contains(x.Source) || seedKeys.Contains(x.Target)) &&
                byKey.ContainsKey(x.Source) && byKey.ContainsKey(x.Target))
            .Take(45).ToArray();
        var selected = seeds.Select(x => x.Key)
            .Concat(edges.SelectMany(x => new[] { x.Source, x.Target })).Distinct().ToArray();

        var relevant = selected.Concat(exact).ToHashSet();
        var relevantIds = relevant.Select(x => x.Id).Distinct().ToArray();
        var eventLinks = await db.WorldEventParticipants.AsNoTracking()
            .Where(x => x.IsActive && relevantIds.Contains(x.EntityId) &&
                db.WorldEvents.Any(e => e.Id == x.EventId && e.WorldId == worldId && e.IsActive))
            .ToListAsync(cancellationToken);
        var eventMentions = await db.EntityMentions.AsNoTracking()
            .Where(x => x.WorldId == worldId && x.SourceType == WorldEntityType.Event && relevantIds.Contains(x.TargetId))
            .ToListAsync(cancellationToken);
        var linkedEvents = eventLinks.Where(x => relevant.Contains(new(x.EntityType, x.EntityId))).Select(x => x.EventId)
            .Concat(eventMentions.Where(x => relevant.Contains(new(x.TargetType, x.TargetId))).Select(x => x.SourceId)).ToHashSet();
        var events = entries.Where(x => x.Type == WorldEntityType.Event &&
                (exact.Contains(x.Key) || relevant.Contains(x.Key) || linkedEvents.Contains(x.Id) ||
                 (x.PlaceId is Guid place && relevant.Contains(new(WorldEntityType.Place, place))) ||
                 Relevance(x, normalized, terms) >= 20))
            .OrderByDescending(x => exact.Contains(x.Key)).ThenByDescending(x => relevant.Contains(x.Key))
            .ThenBy(x => x.SortOrder).ThenBy(x => x.Id).Take(25).OrderBy(x => x.SortOrder).ThenBy(x => x.Id).ToArray();
        if (events.Length == 0 && chapter is null)
            events = entries.Where(x => x.Type == WorldEntityType.Event).OrderBy(x => x.SortOrder).ThenBy(x => x.Id).Take(8).ToArray();

        var budget = Math.Max(0, settings.MaxContextChars);
        var worldName = await db.Worlds.AsNoTracking().Where(x => x.Id == worldId).Select(x => x.Name)
            .SingleOrDefaultAsync(cancellationToken);
        var records = new List<string>();
        var citations = new List<CanonCitation>();
        var included = new HashSet<EntityKey>();
        var profiles = selected.Where(x => x.Type != WorldEntityType.Event).Take(70).ToArray();
        var attributes = await ReadAttributesAsync(profiles.Where(x => x.Type is WorldEntityType.Character or WorldEntityType.Group
            or WorldEntityType.Place or WorldEntityType.CustomEntity).ToArray(), worldId, cancellationToken);
        var used = 0;

        AddRecord(new { world = worldName });
        // Reserve space for the timeline, then give any unused space to the relation records.
        var entityBudget = events.Length == 0 ? budget : budget - budget / 4;
        foreach (var key in profiles)
            AddEntry(byKey[key], attributes.GetValueOrDefault(key), entityBudget);
        foreach (var entry in events)
            AddEntry(entry, null, budget);
        foreach (var edge in edges.Where(x => included.Contains(x.Source) && included.Contains(x.Target)))
            AddRecord(new { source = edge.Source.Id, target = edge.Target.Id, edge.Row.RelationType,
                edge.Row.Label, edge.Row.IsBidirectional, notes = Limit(edge.Row.Notes, 200) });

        return new(string.Join('\n', records), citations);

        void Add(WorldEntityType type, Guid? id)
        {
            if (id.HasValue) exact.Add(new(type, id.Value));
        }

        void AddEntry(CanonEntry entry, string? raw, int limit)
        {
            var fields = ReadKeyAttributes(raw);
            var participants = entry.Type == WorldEntityType.Event ? eventLinks.Where(x => x.EventId == entry.Id)
                .Take(6).Select(x => new { x.EntityId, x.EntityType, x.Role }).ToArray() : null;
            var record = new { entry.Type, entry.Id, entry.Name, summary = Limit(entry.Summary, 400),
                attributes = fields, entry.SortOrder, entry.DateLabel, entry.Era, entry.PlaceId, entry.Category, participants };
            if (!AddRecord(record, limit) &&
                !AddRecord(new { entry.Type, entry.Id, entry.Name, summary = Limit(entry.Summary, 160),
                    entry.SortOrder, entry.DateLabel, entry.Era }, limit)) return;
            included.Add(entry.Key);
            citations.Add(new(entry.Type, entry.Id, entry.Name, entry.ParentId));
        }

        bool AddRecord<T>(T record, int? limit = null)
        {
            var line = JsonSerializer.Serialize(record, Json);
            var next = used + (used == 0 ? 0 : 1) + line.Length;
            if (next > (limit ?? budget)) return false;
            records.Add(line);
            used = next;
            return true;
        }
    }

    public static async Task<List<CanonEntry>> ReadCatalogAsync(AfsanDbContext db, Guid world, CancellationToken ct)
    {
        var entries = await db.Characters.AsNoTracking().Where(x => x.WorldId == world)
            .Select(x => new CanonEntry(WorldEntityType.Character, x.Id, x.Name, x.Summary, x.Aliases, null, null, null, null, null)).ToListAsync(ct);
        entries.AddRange(await db.Places.AsNoTracking().Where(x => x.WorldId == world)
            .Select(x => new CanonEntry(WorldEntityType.Place, x.Id, x.Name, x.Summary, x.Aliases, null, null, null, null, null)).ToListAsync(ct));
        entries.AddRange(await db.Factions.AsNoTracking().Where(x => x.WorldId == world)
            .Select(x => new CanonEntry(WorldEntityType.Group, x.Id, x.Name, x.Summary, x.Aliases, null, null, null, null, null)).ToListAsync(ct));
        entries.AddRange(await db.CustomEntities.AsNoTracking().Where(x => x.WorldId == world && x.IsActive && x.CustomEntityType!.IsActive)
            .Select(x => new CanonEntry(WorldEntityType.CustomEntity, x.Id, x.Name, x.Summary, null, x.CustomEntityTypeId, null, null, null, null)).ToListAsync(ct));
        entries.AddRange(await db.WorldEvents.AsNoTracking().Where(x => x.WorldId == world && x.IsActive)
            .Select(x => new CanonEntry(WorldEntityType.Event, x.Id, x.Title, x.Summary, null, null, x.PlaceId, x.SortOrder, x.DateLabel, x.Era)
                { Category = x.Category }).ToListAsync(ct));
        return entries;
    }

    public sealed record CanonEntry(WorldEntityType Type, Guid Id, string Name, string? Summary, string[]? Aliases,
        Guid? ParentId, Guid? PlaceId, double? SortOrder, string? DateLabel, string? Era)
    {
        public string? Category { get; init; }
        public EntityKey Key => new(Type, Id);
        public IEnumerable<string> Names => (Aliases ?? []).Prepend(Name);
    }

    public static string Normalize(string? value) => WordSeparator().Replace((value ?? "").Normalize()
        .Replace('ي', 'ی').Replace('ى', 'ی').Replace('ك', 'ک').ToLowerInvariant(), " ").Trim();

    private async Task<Dictionary<EntityKey, string?>> ReadAttributesAsync(EntityKey[] keys, Guid world, CancellationToken ct)
    {
        var result = new Dictionary<EntityKey, string?>();
        foreach (var group in keys.GroupBy(x => x.Type))
        {
            var ids = group.Select(x => x.Id).ToArray();
            var query = group.Key switch
            {
                WorldEntityType.Character => db.Characters.Where(x => x.WorldId == world && ids.Contains(x.Id)).Select(x => new AttributeRow(x.Id, x.AttributesJson)),
                WorldEntityType.Place => db.Places.Where(x => x.WorldId == world && ids.Contains(x.Id)).Select(x => new AttributeRow(x.Id, x.AttributesJson)),
                WorldEntityType.Group => db.Factions.Where(x => x.WorldId == world && ids.Contains(x.Id)).Select(x => new AttributeRow(x.Id, x.AttributesJson)),
                WorldEntityType.CustomEntity => db.CustomEntities.Where(x => x.WorldId == world && ids.Contains(x.Id) && x.IsActive).Select(x => new AttributeRow(x.Id, x.AttributesJson)),
                _ => throw new ArgumentOutOfRangeException(nameof(keys))
            };
            foreach (var row in await query.ToListAsync(ct)) result.Add(new(group.Key, row.Id), row.Value);
        }
        return result;
    }

    private sealed record AttributeRow(Guid Id, string? Value);

    private static object[]? ReadKeyAttributes(string? raw)
    {
        if (raw is null) return null;
        using var json = JsonDocument.Parse(raw);
        if (!LoreDocument.ValidAttributes(json.RootElement)) return null;
        return json.RootElement.EnumerateArray().Take(6).Select(x => (object)new
        {
            key = x.GetProperty("key").GetString(),
            value = Limit(x.GetProperty("value").GetString(), 140)
        }).ToArray();
    }

    private static int Relevance(CanonEntry item, string query, HashSet<string> terms)
    {
        foreach (var name in item.Names.Select(Normalize).Where(x => x.Length > 0))
        {
            if ((" " + query + " ").Contains(" " + name + " ", StringComparison.Ordinal)) return 30;
            if (name.Split(' ').Any(terms.Contains)) return 20;
        }
        return Normalize(item.Summary).Split(' ').Any(terms.Contains) ? 5 : 0;
    }

    private static string? Limit(string? value, int length) => value is not null && value.Length > length
        ? value[..(char.IsLowSurrogate(value[length]) ? length - 1 : length)] : value;

    [GeneratedRegex(@"[^\p{L}\p{N}\p{M}]+", RegexOptions.CultureInvariant)]
    private static partial Regex WordSeparator();
}
