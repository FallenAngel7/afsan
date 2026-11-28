using System.Security.Claims;
using Afsan.Domain.Entities;
using Afsan.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using static Afsan.API.Features.WorldEndpoints;

namespace Afsan.API.Features;

public static class ChapterArcEndpoints
{
    private static readonly HashSet<string> EditableRoles = [ChapterCastSync.RolePresent, ChapterCastSync.RoleMentioned];

    public sealed record CastWrite(string? Role, string? EmotionalState, string? ArcNote, string? Version);

    public static void MapChapterArcs(this WebApplication app)
    {
        var world = app.MapGroup("/api/worlds/{worldId:guid}").RequireAuthorization();
        var chapter = world.MapGroup("/chapters/{chapterId:guid}");
        chapter.MapGet("/cast", GetCast);
        chapter.MapPut("/cast/{characterId:guid}", UpsertCastMember);
        chapter.MapDelete("/cast/{characterId:guid}", RemoveCastMember);
        world.MapGet("/stories/{storyId:guid}/character-arcs", GetStoryCharacterArcs);
    }

    private static async Task<IResult> GetCast(Guid worldId, Guid chapterId, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct)
    {
        var chapter = await AiLoreEndpoints.Chapters(db, worldId, user.UserId()).AsNoTracking()
            .SingleOrDefaultAsync(x => x.Id == chapterId, ct);
        if (chapter is null) return Results.NotFound();

        await ChapterCastSync.EnsureTextScanned(db, worldId, chapter, ct);

        var arcs = await ChapterCastSync.ActiveArcs(db, worldId, chapterId).AsNoTracking().ToListAsync(ct);
        var characterIds = arcs.Select(x => x.CharacterId).Distinct().ToArray();
        var characters = await db.Characters.AsNoTracking()
            .Where(c => c.WorldId == worldId && characterIds.Contains(c.Id))
            .ToDictionaryAsync(c => c.Id, ct);

        var previousChapters = await db.Chapters.AsNoTracking()
            .Where(c => c.WorldId == worldId && c.StoryId == chapter.StoryId && c.IsActive
                && c.OrderIndex < chapter.OrderIndex)
            .Select(c => new { c.Id, c.Title, c.OrderIndex })
            .ToListAsync(ct);
        var previousIds = previousChapters.Select(c => c.Id).ToArray();
        var previousArcs = previousIds.Length == 0
            ? []
            : await db.ChapterCharacterArcs.AsNoTracking()
                .Where(a => a.WorldId == worldId && a.IsActive && previousIds.Contains(a.ChapterId)
                    && characterIds.Contains(a.CharacterId))
                .Select(a => new { a.ChapterId, a.CharacterId, a.EmotionalState, a.ArcNote })
                .ToListAsync(ct);

        var chapterById = previousChapters.ToDictionary(c => c.Id);
        var lastSeenByCharacter = previousArcs
            .Select(a => (Arc: a, Chapter: chapterById.GetValueOrDefault(a.ChapterId)))
            .Where(x => x.Chapter is not null)
            .GroupBy(x => x.Arc.CharacterId)
            .ToDictionary(
                g => g.Key,
                g =>
                {
                    var best = g.OrderByDescending(x => x.Chapter!.OrderIndex).First();
                    return new
                    {
                        chapterId = best.Chapter!.Id,
                        chapterTitle = best.Chapter.Title,
                        orderIndex = best.Chapter.OrderIndex,
                        emotionalState = best.Arc.EmotionalState,
                        arcNote = best.Arc.ArcNote
                    };
                });

        object? LastSeen(Guid characterId) =>
            lastSeenByCharacter.TryGetValue(characterId, out var seen) ? seen : null;

        var roleOrder = new Dictionary<string, int>(StringComparer.Ordinal)
        {
            [ChapterCastSync.RolePov] = 0,
            [ChapterCastSync.RolePresent] = 1,
            [ChapterCastSync.RoleMentioned] = 2
        };

        var cast = arcs
            .Where(a => characters.ContainsKey(a.CharacterId))
            .OrderBy(a => roleOrder.GetValueOrDefault(a.Role, 9))
            .ThenBy(a => characters[a.CharacterId].Name, StringComparer.Ordinal)
            .ThenBy(a => a.CharacterId)
            .Select(a =>
            {
                var character = characters[a.CharacterId];
                return new
                {
                    characterId = a.CharacterId,
                    name = character.Name,
                    avatarUrl = character.AvatarUrl,
                    shortBio = Truncate(character.Summary, 200),
                    role = a.Role,
                    emotionalState = a.EmotionalState,
                    arcNote = a.ArcNote,
                    source = a.Source,
                    version = Version(a.Version),
                    lastSeen = LastSeen(a.CharacterId)
                };
            })
            .ToList();

        var castIdSet = cast.Select(c => c.characterId).ToHashSet();
        var sceneRelations = Array.Empty<object>();
        if (castIdSet.Count >= 2)
        {
            var relations = await db.EntityRelations.AsNoTracking()
                .Where(r => r.WorldId == worldId && r.IsActive
                    && r.SourceType == WorldEntityType.Character
                    && r.TargetType == WorldEntityType.Character
                    && castIdSet.Contains(r.SourceId)
                    && castIdSet.Contains(r.TargetId))
                .OrderBy(r => r.Label).ThenBy(r => r.Id)
                .ToListAsync(ct);
            sceneRelations = relations.Select(r => (object)new
            {
                fromCharacterId = r.SourceId,
                toCharacterId = r.TargetId,
                fromName = characters.GetValueOrDefault(r.SourceId)?.Name ?? "",
                toName = characters.GetValueOrDefault(r.TargetId)?.Name ?? "",
                label = string.IsNullOrWhiteSpace(r.Label) ? r.RelationType : r.Label
            }).ToArray();
        }

        return Results.Ok(new { cast, sceneRelations });
    }

    private static Task<IResult> UpsertCastMember(Guid worldId, Guid chapterId, Guid characterId, CastWrite input,
        ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        var chapter = await AiLoreEndpoints.Chapters(db, worldId, user.UserId())
            .SingleOrDefaultAsync(x => x.Id == chapterId, ct);
        if (chapter is null) return Results.NotFound();
        if (!await db.Characters.AnyAsync(c => c.WorldId == worldId && c.Id == characterId, ct))
            return Results.NotFound();

        var role = string.IsNullOrWhiteSpace(input.Role) ? null : input.Role.Trim();
        if (role is not null && role != ChapterCastSync.RolePov && !EditableRoles.Contains(role))
            return AiLoreEndpoints.Invalid("نقش شخصیت نامعتبر است.");
        if (role == ChapterCastSync.RolePov && chapter.PovCharacterId != characterId)
            return AiLoreEndpoints.Invalid("نقش راوی فقط از طریق شخصیت راوی فصل تنظیم می‌شود.");

        if (input.EmotionalState?.Trim().Length is > 120)
            return AiLoreEndpoints.Invalid("حالت احساسی حداکثر ۱۲۰ نویسه است.");
        if (input.ArcNote?.Trim().Length is > 500)
            return AiLoreEndpoints.Invalid("یادداشت مسیر حداکثر ۵۰۰ نویسه است.");

        var arc = await ChapterCastSync.ActiveArcs(db, worldId, chapterId)
            .SingleOrDefaultAsync(x => x.CharacterId == characterId, ct);
        var now = DateTime.UtcNow;

        if (arc is null)
        {
            var newRole = role ?? ChapterCastSync.RolePresent;
            if (newRole == ChapterCastSync.RolePov && chapter.PovCharacterId != characterId)
                newRole = ChapterCastSync.RolePresent;
            if (chapter.PovCharacterId == characterId)
                newRole = ChapterCastSync.RolePov;

            arc = new ChapterCharacterArc
            {
                Id = Guid.NewGuid(),
                WorldId = worldId,
                StoryId = chapter.StoryId,
                ChapterId = chapterId,
                CharacterId = characterId,
                Role = newRole,
                EmotionalState = CleanOptional(input.EmotionalState),
                ArcNote = CleanOptional(input.ArcNote),
                Source = ChapterCastSync.SourceManual,
                UpdatedAtUtc = now,
                IsActive = true
            };
            db.ChapterCharacterArcs.Add(arc);
        }
        else
        {
            if (!string.IsNullOrWhiteSpace(input.Version) && input.Version != Version(arc.Version))
                return Stale();

            if (role is not null)
            {
                if (arc.Role == ChapterCastSync.RolePov && role != ChapterCastSync.RolePov)
                    return AiLoreEndpoints.Invalid("نقش راوی را از شخصیت راوی فصل تغییر دهید.");
                if (role != ChapterCastSync.RolePov)
                    arc.Role = role;
            }

            if (input.EmotionalState is not null)
                arc.EmotionalState = CleanOptional(input.EmotionalState);
            if (input.ArcNote is not null)
                arc.ArcNote = CleanOptional(input.ArcNote);

            arc.Source = ChapterCastSync.SourceManual;
            arc.UpdatedAtUtc = now;
        }

        if (!await TrySave(db, ct)) return Stale();
        return Results.Ok(new
        {
            characterId = arc.CharacterId,
            role = arc.Role,
            emotionalState = arc.EmotionalState,
            arcNote = arc.ArcNote,
            source = arc.Source,
            version = Version(arc.Version)
        });
    }, ct);

    private static Task<IResult> RemoveCastMember(Guid worldId, Guid chapterId, Guid characterId,
        ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        if (!await AiLoreEndpoints.Chapters(db, worldId, user.UserId()).AnyAsync(x => x.Id == chapterId, ct))
            return Results.NotFound();

        var arc = await ChapterCastSync.ActiveArcs(db, worldId, chapterId)
            .SingleOrDefaultAsync(x => x.CharacterId == characterId, ct);
        if (arc is null) return Results.NotFound();
        arc.IsActive = false;
        // Recorded as the author's choice so plain-text recognition doesn't re-add this character.
        arc.Source = ChapterCastSync.SourceManual;
        arc.UpdatedAtUtc = DateTime.UtcNow;
        return await TrySave(db, ct) ? Results.NoContent() : Stale();
    }, ct);

    private static async Task<IResult> GetStoryCharacterArcs(Guid worldId, Guid storyId, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct)
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        if (!await db.Stories.AsNoTracking()
                .AnyAsync(s => s.WorldId == worldId && s.Id == storyId && s.IsActive, ct))
            return Results.NotFound();

        var chapters = await db.Chapters.AsNoTracking()
            .Where(c => c.WorldId == worldId && c.StoryId == storyId && c.IsActive)
            .OrderBy(c => c.OrderIndex).ThenBy(c => c.Id)
            .Select(c => new { c.Id, c.OrderIndex, c.Title, c.Status })
            .ToListAsync(ct);

        var chapterIds = chapters.Select(c => c.Id).ToArray();
        var arcs = chapterIds.Length == 0
            ? []
            : await db.ChapterCharacterArcs.AsNoTracking()
                .Where(a => a.WorldId == worldId && a.StoryId == storyId && a.IsActive
                    && chapterIds.Contains(a.ChapterId))
                .ToListAsync(ct);

        var characterIds = arcs.Select(a => a.CharacterId).Distinct().ToArray();
        var characters = await db.Characters.AsNoTracking()
            .Where(c => c.WorldId == worldId && characterIds.Contains(c.Id))
            .OrderBy(c => c.Name).ThenBy(c => c.Id)
            .Select(c => new { c.Id, c.Name, c.AvatarUrl })
            .ToListAsync(ct);

        var chapterIndex = chapters.Select((c, i) => (c.Id, Index: i)).ToDictionary(x => x.Id, x => x.Index);
        var maxIndex = chapters.Count == 0 ? -1 : chapters.Count - 1;

        var characterPayload = characters.Select(character =>
        {
            var appearances = arcs.Where(a => a.CharacterId == character.Id).ToList();
            var byChapter = appearances
                .GroupBy(a => a.ChapterId)
                .ToDictionary(g => g.Key, g => g.First());

            var lastAppearanceIndex = byChapter.Keys
                .Select(id => chapterIndex.GetValueOrDefault(id, -1))
                .DefaultIfEmpty(-1)
                .Max();
            var chaptersSinceLastAppearance = lastAppearanceIndex < 0 || maxIndex < 0
                ? 0
                : Math.Max(0, maxIndex - lastAppearanceIndex);

            return new
            {
                characterId = character.Id,
                name = character.Name,
                avatarUrl = character.AvatarUrl,
                appearanceCount = byChapter.Count,
                chaptersSinceLastAppearance,
                chapters = chapters.Select(ch =>
                {
                    byChapter.TryGetValue(ch.Id, out var arc);
                    return new
                    {
                        chapterId = ch.Id,
                        role = arc?.Role,
                        emotionalState = arc?.EmotionalState,
                        arcNote = arc?.ArcNote
                    };
                }).ToList()
            };
        }).ToList();

        return Results.Ok(new
        {
            chapters = chapters.Select(c => new
            {
                id = c.Id,
                orderIndex = c.OrderIndex,
                title = c.Title,
                status = c.Status
            }),
            characters = characterPayload
        });
    }

    private static string? CleanOptional(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static string? Truncate(string? value, int max)
    {
        if (string.IsNullOrWhiteSpace(value)) return value;
        var trimmed = value.Trim();
        return trimmed.Length <= max
            ? trimmed
            : trimmed[..(char.IsLowSurrogate(trimmed[max]) ? max - 1 : max)];
    }
}
