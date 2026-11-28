using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Afsan.Application.Lore;
using Afsan.Domain.Entities;
using Afsan.Infrastructure.Lore;
using Afsan.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using static Afsan.API.Features.AiLoreEndpoints;
using static Afsan.API.Features.WorldEndpoints;

namespace Afsan.API.Features;

public static class AiLoreExtraction
{
    public sealed record ExtractWrite(string? Text, Guid? SourceChapterId, string? ProviderId);
    public sealed record CommitWrite(DraftEntity?[]? Entities, DraftRelation?[]? Relations, Guid? SourceChapterId);
    public sealed record DraftEntity(Guid DraftId, WorldEntityType Type, string? Name, string? Subtitle, string? Summary,
        JsonElement? Attributes, Guid? CustomEntityTypeId, Guid? ExistingMatchId, string? ExistingMatchName, Guid? ReuseId);
    public sealed record DraftRelation(Guid DraftId, Guid SourceDraftId, Guid TargetDraftId, string? SourceName,
        string? TargetName, string? RelationType, string? Label, bool IsBidirectional);
    private sealed record EntityIdea(WorldEntityType Type, string? Name, string? Subtitle, string? Summary,
        JsonElement? Attributes, Guid? CustomEntityTypeId);
    private sealed record RelationIdea(string? SourceName, string? TargetName, string? RelationType, string? Label, bool IsBidirectional);
    private sealed record ExtractReply(EntityIdea?[]? Entities, RelationIdea?[]? Relations);
    private sealed record CustomTypeChoice(Guid Id, string Name);

    public static async Task<IResult> Extract(Guid worldId, ExtractWrite input, ClaimsPrincipal user, AfsanDbContext db,
        IWorldContextBuilder context, IAiCompletionRouter ai, CancellationToken ct)
    {
        var owner = user.UserId();
        if (!await OwnsWorld(db, owner, worldId, ct)) return Results.NotFound();
        var chapter = input.SourceChapterId is Guid chapterId
            ? await Chapters(db, worldId, owner).AsNoTracking().SingleOrDefaultAsync(x => x.Id == chapterId, ct) : null;
        if (input.SourceChapterId.HasValue && chapter is null) return Results.NotFound();
        if (Clean(input.Text) is not { Length: > 0 and <= 256000 } text)
            return Invalid("متن استخراج باید بین ۱ تا ۲۵۶٬۰۰۰ نویسه باشد.");

        var types = await ReadTypes(db, worldId).ToListAsync(ct);
        var typeIds = types.Select(x => x.Id).ToHashSet();
        var catalog = await WorldContextBuilder.ReadCatalogAsync(db, worldId, ct);
        var drafts = new Dictionary<(WorldEntityType, Guid?, string), DraftEntity>();
        var relations = new List<RelationIdea>();
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(ct);
        deadline.CancelAfter(TimeSpan.FromMinutes(5));
        try
        {
            foreach (var section in Sections(text))
            {
                var canon = await context.BuildAsync(worldId, section, chapter, deadline.Token);
                var reply = await Structured<ExtractReply>(ai, input.ProviderId, CanonInstructions + """

                    از متن کاربر فقط موجودیت‌ها و روابط مشخص در همان متن را استخراج کن. دفتر جهان فقط برای تشخیص زمینه است.
                    نوع‌ها: ۱ مکان، ۲ شخصیت، ۳ گروه، ۵ رویداد، ۸ موجودیت سفارشی.
                    برای مکان subtitle یکی از settlement, region, landmark, other باشد. برای رویداد subtitle برچسب تاریخ است.
                    attributes آرایه‌ای از {key,value} باشد. کلیدهای مجاز رویداد era, dateLabel, category, color هستند.
                    برای سفارشی customEntityTypeId را از فهرست انتخاب کن یا null بده تا نویسنده انتخاب کند.
                    رابطه فقط بین دو نام در entities باشد. نام‌های تکراری یا مبهم را در روابط به کار نبر.
                    قالب: {"entities":[{"type":2,"name":"نام","subtitle":null,"summary":null,"attributes":[],"customEntityTypeId":null}],
                    "relations":[{"sourceName":"نام","targetName":"نام دیگر","relationType":"related","label":"عنوان رابطه","isBidirectional":false}]}.
                    نوع‌های سفارشی:
                    """ + "\n" + JsonSerializer.Serialize(types.Take(60), Json) + "\nداده‌های مرجع دفتر جهان:\n" + canon.Text,
                    [], section, deadline.Token);
                if (reply.Entities is not { Length: <= 60 } || reply.Relations is not { Length: <= 120 })
                    throw InvalidProvider();
                foreach (var item in reply.Entities.OfType<EntityIdea>())
                {
                    var typeId = item.Type == WorldEntityType.CustomEntity && item.CustomEntityTypeId is Guid id && typeIds.Contains(id)
                        ? id : (Guid?)null;
                    var subtitle = item.Type == WorldEntityType.Place && !ValidPlaceKind(item.Subtitle) ? "other" : Clean(item.Subtitle);
                    var draft = new DraftEntity(Guid.NewGuid(), item.Type, Clean(item.Name), subtitle,
                        Clean(item.Summary), item.Attributes, typeId, null, null, null);
                    if (!ValidEntity(draft, typeIds, true)) throw InvalidProvider();
                    var key = (draft.Type, typeId, WorldContextBuilder.Normalize(draft.Name));
                    if (drafts.ContainsKey(key)) continue;
                    var match = FindMatch(catalog, draft);
                    drafts.Add(key, draft with { ExistingMatchId = match?.Id, ExistingMatchName = match?.Name });
                }
                relations.AddRange(reply.Relations.OfType<RelationIdea>());
            }
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            throw new AiCompletionException(504, "زمان استخراج از متن به پایان رسید.");
        }

        var byName = drafts.Values.ToLookup(x => WorldContextBuilder.Normalize(x.Name));
        var proposals = new List<DraftRelation>();
        var seen = new HashSet<(Guid, Guid, string, string, bool)>();
        foreach (var item in relations)
        {
            var source = byName[WorldContextBuilder.Normalize(item.SourceName)].Take(2).ToArray();
            var target = byName[WorldContextBuilder.Normalize(item.TargetName)].Take(2).ToArray();
            var type = Clean(item.RelationType);
            var label = Clean(item.Label);
            if (source.Length != 1 || target.Length != 1 || source[0].DraftId == target[0].DraftId ||
                type is not { Length: <= 40 } || label is not { Length: <= 160 }) continue;
            var key = RelationKey(source[0].DraftId, target[0].DraftId, type, label, item.IsBidirectional);
            if (seen.Add(key)) proposals.Add(new(Guid.NewGuid(), source[0].DraftId, target[0].DraftId, source[0].Name,
                target[0].Name, type, label, item.IsBidirectional));
        }
        if (drafts.Count > 1000 || proposals.Count > 2000)
            return Invalid("تعداد پیشنهادها زیاد است. بخش کوچک‌تری از فصل را انتخاب کنید.");
        return Results.Ok(new { entities = drafts.Values, relations = proposals });
    }

    public static Task<IResult> Commit(Guid worldId, CommitWrite input, ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct)
    {
        var owner = user.UserId();
        var createdAt = DateTimeOffset.UtcNow;
        return InTransaction(db, async () =>
        {
            if (!await OwnsWorld(db, owner, worldId, ct)) return Results.NotFound();
            if (input.SourceChapterId is Guid chapterId &&
                !await Chapters(db, worldId, owner).AnyAsync(x => x.Id == chapterId, ct)) return Results.NotFound();
            if (input.Entities is not { Length: > 0 and <= 1000 } || input.Relations is not { Length: <= 2000 } ||
                input.Entities.Any(x => x is null || x.DraftId == Guid.Empty) ||
                input.Relations.Any(x => x is null || x.DraftId == Guid.Empty))
                return Invalid("موارد انتخاب‌شده برای ثبت نامعتبرند.");

            var entities = input.Entities.OfType<DraftEntity>().ToArray();
            var relations = input.Relations.OfType<DraftRelation>().ToArray();
            if (entities.Select(x => x.DraftId).Distinct().Count() != entities.Length ||
                relations.Select(x => x.DraftId).Distinct().Count() != relations.Length)
                return Invalid("شناسهٔ پیش‌نویس تکراری است.");
            var types = (await ReadTypes(db, worldId).ToListAsync(ct)).Select(x => x.Id).ToHashSet();
            var catalog = await WorldContextBuilder.ReadCatalogAsync(db, worldId, ct);
            var known = catalog.ToDictionary(x => x.Key);
            var names = catalog.SelectMany(x => x.Names.Select(name =>
                (x.Type, x.ParentId, Name: WorldContextBuilder.Normalize(name), Entry: x)))
                .ToLookup(x => (x.Type, x.ParentId, x.Name), x => x.Entry.Id);
            var destinations = new Dictionary<Guid, EntityKey>();
            var newNames = new HashSet<(WorldEntityType, Guid?, string)>();
            var toCreate = new List<(DraftEntity Draft, Guid Id)>();
            var alreadyCreated = new List<(DraftEntity Draft, Guid Id)>();

            foreach (var draft in entities)
            {
                if (!ValidType(draft.Type)) return Invalid("نوع پرونده نامعتبر است.");
                if (draft.ReuseId is Guid reuseId)
                {
                    var key = new EntityKey(draft.Type, reuseId);
                    if (!known.ContainsKey(key)) return Stale();
                    destinations.Add(draft.DraftId, key);
                    continue;
                }
                if (!ValidEntity(draft, types, false)) return Invalid("نام، نوع یا ویژگی‌های یکی از پرونده‌ها نامعتبر است.");
                var id = ScopedId(worldId, draft.DraftId, (int)draft.Type);
                var nameKey = (draft.Type, draft.CustomEntityTypeId, WorldContextBuilder.Normalize(draft.Name));
                if (!newNames.Add(nameKey) || names[nameKey].Any(existing => existing != id))
                    return Results.Conflict(new { message = $"پرونده‌ای با نام «{draft.Name}» وجود دارد. نام را تغییر دهید یا پروندهٔ موجود را برگزینید." });
                var entityKey = new EntityKey(draft.Type, id);
                if (known.TryGetValue(entityKey, out var previous))
                {
                    if (previous.Name != Clean(draft.Name) || previous.ParentId != draft.CustomEntityTypeId ||
                        previous.Summary != Clean(draft.Summary)) return Stale();
                    alreadyCreated.Add((draft, id));
                }
                else toCreate.Add((draft, id));
                destinations.Add(draft.DraftId, entityKey);
            }
            if (alreadyCreated.Count > 0 && toCreate.Count > 0) return Stale();

            var relationRows = new List<EntityRelation>();
            var ids = destinations.Values.Select(x => x.Id).Distinct().ToArray();
            var requestRelationIds = relations.Select(x => ScopedId(worldId, x.DraftId, 0)).ToArray();
            var previousRelations = await db.EntityRelations.AsNoTracking()
                .Where(x => x.WorldId == worldId && ((ids.Contains(x.SourceId) && ids.Contains(x.TargetId) && x.IsActive) ||
                    requestRelationIds.Contains(x.Id))).ToListAsync(ct);
            var relationKeys = previousRelations.Where(x => x.IsActive).GroupBy(x => RelationKey(x.SourceId, x.TargetId,
                x.RelationType, x.Label, x.IsBidirectional)).ToDictionary(x => x.Key, x => x.First());
            var savedRelationIds = new HashSet<Guid>();
            foreach (var draft in relations)
            {
                if (!destinations.TryGetValue(draft.SourceDraftId, out var source) ||
                    !destinations.TryGetValue(draft.TargetDraftId, out var target) || source == target ||
                    Clean(draft.RelationType) is not { Length: <= 40 } type || Clean(draft.Label) is not { Length: <= 160 } label)
                    return Invalid("رابطه باید دو پروندهٔ انتخاب‌شده و عنوان معتبر داشته باشد.");
                var key = RelationKey(source.Id, target.Id, type, label, draft.IsBidirectional);
                var relationId = ScopedId(worldId, draft.DraftId, 0);
                if (previousRelations.FirstOrDefault(x => x.Id == relationId) is { } previous &&
                    (!previous.IsActive || key != RelationKey(previous.SourceId, previous.TargetId,
                        previous.RelationType, previous.Label, previous.IsBidirectional))) return Stale();
                if (relationKeys.TryGetValue(key, out var relation))
                {
                    savedRelationIds.Add(relation.Id);
                    continue;
                }
                if (alreadyCreated.Count > 0) return Stale();
                relation = new EntityRelation { Id = relationId, WorldId = worldId, SourceType = source.Type, SourceId = source.Id,
                    TargetType = target.Type, TargetId = target.Id, RelationType = type, Label = label, IsBidirectional = draft.IsBidirectional };
                relationKeys.Add(key, relation);
                relationRows.Add(relation);
                savedRelationIds.Add(relation.Id);
            }
            if (toCreate.Count == 0 && alreadyCreated.Count == 0 && savedRelationIds.Count == 0)
                return Invalid("برای ثبت، پرونده یا رابطهٔ تازه‌ای را انتخاب کنید.");

            var newEventIds = toCreate.Where(x => x.Draft.Type == WorldEntityType.Event).Select(x => x.Id).ToArray();
            var newCustomIds = toCreate.Where(x => x.Draft.Type == WorldEntityType.CustomEntity).Select(x => x.Id).ToArray();
            if ((newEventIds.Length > 0 && await db.WorldEvents.AnyAsync(x => newEventIds.Contains(x.Id), ct)) ||
                (newCustomIds.Length > 0 && await db.CustomEntities.AnyAsync(x => newCustomIds.Contains(x.Id), ct)))
                return Stale();

            var lastOrder = newEventIds.Length == 0 ? 0 : await db.WorldEvents.Where(x => x.WorldId == worldId && x.IsActive)
                .MaxAsync(x => (double?)x.SortOrder, ct) ?? -1;
            foreach (var (draft, id) in toCreate)
                Insert(db, worldId, draft, id, createdAt, draft.Type == WorldEntityType.Event ? ++lastOrder : 0);
            db.EntityRelations.AddRange(relationRows);
            await db.SaveChangesAsync(ct);
            return Results.Ok(new { entities = entities.Select(x => new { x.DraftId, destinations[x.DraftId].Type,
                destinations[x.DraftId].Id }), relationIds = savedRelationIds });
        }, ct);
    }

    private static IQueryable<CustomTypeChoice> ReadTypes(AfsanDbContext db, Guid worldId) =>
        db.CustomEntityTypes.AsNoTracking().Where(x => x.WorldId == worldId && x.IsActive)
            .OrderBy(x => x.SortOrder).ThenBy(x => x.Id).Select(x => new CustomTypeChoice(x.Id, x.Name));

    private static WorldContextBuilder.CanonEntry? FindMatch(List<WorldContextBuilder.CanonEntry> catalog, DraftEntity draft)
    {
        var name = WorldContextBuilder.Normalize(draft.Name);
        var candidates = catalog.Where(x => x.Type == draft.Type &&
            (draft.CustomEntityTypeId is null || x.ParentId == draft.CustomEntityTypeId)).ToArray();
        return candidates.Where(x => x.Names.Any(alias => WorldContextBuilder.Normalize(alias) == name))
            .OrderBy(x => x.Id).FirstOrDefault() ?? candidates.Where(x =>
                x.Names.Any(alias => Similar(WorldContextBuilder.Normalize(alias), name)))
            .OrderBy(x => x.Name, StringComparer.Ordinal).ThenBy(x => x.Id).FirstOrDefault();
    }

    private static bool Similar(string left, string right)
    {
        if (Math.Min(left.Length, right.Length) < 5 || Math.Abs(left.Length - right.Length) > 1) return false;
        if (left.Length > right.Length) (left, right) = (right, left);
        var mismatch = 0;
        while (mismatch < left.Length && left[mismatch] == right[mismatch]) mismatch++;
        if (left.Length == right.Length)
            return mismatch == left.Length || left.AsSpan(mismatch + 1).SequenceEqual(right.AsSpan(mismatch + 1));
        return left.AsSpan(mismatch).SequenceEqual(right.AsSpan(mismatch + 1));
    }

    private static bool ValidType(WorldEntityType type) => type is WorldEntityType.Character or WorldEntityType.Place or
        WorldEntityType.Group or WorldEntityType.Event or WorldEntityType.CustomEntity;

    private static bool ValidPlaceKind(string? kind) => kind is "settlement" or "region" or "landmark" or "other";

    private static bool ValidEntity(DraftEntity draft, HashSet<Guid> types, bool preview)
    {
        if (!ValidType(draft.Type) || Clean(draft.Name) is not { } name ||
            name.Length > (draft.Type is WorldEntityType.Event or WorldEntityType.CustomEntity ? 200 : 160) ||
            WorldContextBuilder.Normalize(name).Length == 0 || Clean(draft.Summary)?.Length > 500 ||
            draft.Attributes is { } data && !LoreDocument.ValidAttributes(data)) return false;
        var subtitle = Clean(draft.Subtitle);
        return draft.Type switch
        {
            WorldEntityType.Place => draft.CustomEntityTypeId is null && (subtitle is null || ValidPlaceKind(subtitle)),
            WorldEntityType.CustomEntity => subtitle?.Length is not > 200 &&
                (draft.CustomEntityTypeId is Guid id ? types.Contains(id) : preview),
            WorldEntityType.Event => draft.CustomEntityTypeId is null && subtitle?.Length is not > 100 && ValidEventAttributes(draft),
            _ => draft.CustomEntityTypeId is null && subtitle?.Length is not > 500
        };
    }

    private static Dictionary<string, string?> EventFields(DraftEntity draft) =>
        (draft.Attributes?.EnumerateArray().ToArray() ?? []).GroupBy(x => x.GetProperty("key").GetString()!)
            .ToDictionary(x => x.Key, x => Clean(x.First().GetProperty("value").GetString()), StringComparer.Ordinal);

    private static bool ValidEventAttributes(DraftEntity draft) => EventFields(draft).All(x => x.Key switch
    {
        "era" or "dateLabel" => x.Value?.Length is not > 100,
        "category" => x.Value is null or "battle" or "political" or "personal" or "myth" or "other",
        "color" => x.Value?.Length is not > 32,
        _ => false
    });

    private static (Guid, Guid, string, string, bool) RelationKey(Guid source, Guid target, string type, string label, bool twoWay)
    {
        if (twoWay && source.CompareTo(target) > 0) (source, target) = (target, source);
        return (source, target, type, label, twoWay);
    }

    private static Guid ScopedId(Guid world, Guid draft, int kind) =>
        new(SHA256.HashData(Encoding.UTF8.GetBytes($"afsan-lore:{world:N}:{draft:N}:{kind}")).AsSpan(0, 16));

    private static void Insert(AfsanDbContext db, Guid world, DraftEntity draft, Guid id, DateTimeOffset now, double order)
    {
        var name = draft.Name!.Trim();
        var subtitle = Clean(draft.Subtitle);
        var summary = Clean(draft.Summary);
        var fields = draft.Attributes?.GetRawText();
        switch (draft.Type)
        {
            case WorldEntityType.Character:
                db.Characters.Add(new Character { Id = id, WorldId = world, Name = name, Subtitle = subtitle,
                    Summary = summary, AttributesJson = fields, UpdatedAt = now });
                break;
            case WorldEntityType.Place:
                db.Places.Add(new Place { Id = id, WorldId = world, Name = name, Kind = subtitle ?? "other",
                    Summary = summary, AttributesJson = fields });
                break;
            case WorldEntityType.Group:
                db.Factions.Add(new Faction { Id = id, WorldId = world, Name = name, Subtitle = subtitle,
                    Summary = summary, AttributesJson = fields });
                break;
            case WorldEntityType.CustomEntity:
                db.CustomEntities.Add(new CustomEntity { Id = id, WorldId = world, Name = name, Subtitle = subtitle,
                    Summary = summary, AttributesJson = fields, CustomEntityTypeId = draft.CustomEntityTypeId!.Value });
                break;
            case WorldEntityType.Event:
                var attributes = EventFields(draft);
                db.WorldEvents.Add(new WorldEvent { Id = id, WorldId = world, Title = name, Summary = summary,
                    DateLabel = attributes.GetValueOrDefault("dateLabel") ?? subtitle, Era = attributes.GetValueOrDefault("era"),
                    Category = attributes.GetValueOrDefault("category"), Color = attributes.GetValueOrDefault("color"), SortOrder = order });
                break;
        }
    }
}
