using System.Text.Json;
using Afsan.Application.Lore;
using Afsan.Domain.Entities;
using Afsan.Infrastructure.Lore;
using Afsan.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Afsan.API.Features;

internal static class ChapterCastSync
{
    internal const string RolePov = "pov";
    internal const string RolePresent = "present";
    internal const string RoleMentioned = "mentioned";
    internal const string SourceAuto = "auto";
    internal const string SourceAi = "ai";
    internal const string SourceManual = "manual";

    internal static async Task SyncFromChapterSave(AfsanDbContext db, Guid worldId, Guid storyId, Guid chapterId,
        Guid? povCharacterId, string? plainText, CancellationToken ct)
    {
        var mentionedIds = await db.EntityMentions.AsNoTracking()
            .Where(m => m.WorldId == worldId
                && m.SourceType == WorldEntityType.Chapter
                && m.SourceId == chapterId
                && m.TargetType == WorldEntityType.Character)
            .Select(m => m.TargetId)
            .Distinct()
            .ToListAsync(ct);

        var arcs = await ActiveArcs(db, worldId, chapterId).ToListAsync(ct);
        var byCharacter = arcs.ToDictionary(x => x.CharacterId);
        var now = DateTime.UtcNow;

        if (povCharacterId is { } povId)
        {
            if (byCharacter.TryGetValue(povId, out var existing))
            {
                if (existing.Source != SourceManual)
                {
                    existing.Role = RolePov;
                    if (existing.Source == SourceAuto || existing.Source == SourceAi)
                        existing.Source = SourceAuto;
                    existing.UpdatedAtUtc = now;
                }
            }
            else
            {
                var row = NewArc(worldId, storyId, chapterId, povId, RolePov, SourceAuto, now);
                db.ChapterCharacterArcs.Add(row);
                byCharacter[povId] = row;
            }
        }

        foreach (var characterId in mentionedIds)
        {
            if (byCharacter.ContainsKey(characterId)) continue;
            var row = NewArc(worldId, storyId, chapterId, characterId, RolePresent, SourceAuto, now);
            db.ChapterCharacterArcs.Add(row);
            byCharacter[characterId] = row;
        }

        if (string.IsNullOrWhiteSpace(plainText)) return;

        // Plain-text recognition: names written as ordinary prose (no @mention) still join the cast.
        var candidates = await db.Characters.AsNoTracking()
            .Where(c => c.WorldId == worldId)
            .Select(c => new CharacterTextScanner.Candidate(c.Id, c.Name, c.Aliases))
            .ToListAsync(ct);
        var textIds = CharacterTextScanner.Find(plainText, candidates)
            .Where(id => !byCharacter.ContainsKey(id))
            .ToArray();
        if (textIds.Length == 0) return;

        // A character the author removed from this chapter's cast stays removed.
        var removed = await db.ChapterCharacterArcs.AsNoTracking()
            .Where(x => x.WorldId == worldId && x.ChapterId == chapterId && !x.IsActive
                && textIds.Contains(x.CharacterId))
            .Select(x => x.CharacterId)
            .Distinct()
            .ToListAsync(ct);

        foreach (var characterId in textIds.Except(removed))
        {
            var row = NewArc(worldId, storyId, chapterId, characterId, RolePresent, SourceAuto, now);
            db.ChapterCharacterArcs.Add(row);
            byCharacter[characterId] = row;
        }
    }

    internal static async Task SyncFromAiArcs(AfsanDbContext db, Guid worldId, Guid storyId, Guid chapterId,
        IEnumerable<ChapterSummarySupport.CharacterArcDto> arcs, CancellationToken ct)
    {
        var characters = await db.Characters.AsNoTracking()
            .Where(c => c.WorldId == worldId)
            .Select(c => new { c.Id, c.Name, c.Aliases })
            .ToListAsync(ct);

        var nameIndex = new Dictionary<string, Guid>(StringComparer.Ordinal);
        foreach (var character in characters)
        {
            foreach (var name in (character.Aliases ?? []).Prepend(character.Name))
            {
                var key = WorldContextBuilder.Normalize(name);
                if (key.Length == 0 || nameIndex.ContainsKey(key)) continue;
                nameIndex[key] = character.Id;
            }
        }

        var existing = await ActiveArcs(db, worldId, chapterId).ToListAsync(ct);
        var byCharacter = existing.ToDictionary(x => x.CharacterId);
        var now = DateTime.UtcNow;

        foreach (var arc in arcs)
        {
            var key = WorldContextBuilder.Normalize(arc.Name);
            if (key.Length == 0 || !nameIndex.TryGetValue(key, out var characterId)) continue;

            var note = Truncate(arc.Change.Trim(), 500);
            var emotion = string.IsNullOrWhiteSpace(arc.EmotionalState)
                ? null
                : Truncate(arc.EmotionalState.Trim(), 120);

            if (byCharacter.TryGetValue(characterId, out var row))
            {
                if (row.Source == SourceManual) continue;
                row.ArcNote = note;
                row.EmotionalState = emotion;
                row.Source = SourceAi;
                row.UpdatedAtUtc = now;
                continue;
            }

            var created = NewArc(worldId, storyId, chapterId, characterId, RoleMentioned, SourceAi, now);
            created.ArcNote = note;
            created.EmotionalState = emotion;
            db.ChapterCharacterArcs.Add(created);
            byCharacter[characterId] = created;
        }
    }

    /// <summary>
    /// Passive cast upsert on cast load: scan chapter text even when some cast rows already exist
    /// (e.g. one manual add must not block detecting other names in the prose). Rows the author
    /// removed (<see cref="ChapterCharacterArc.IsActive"/> = false) stay removed; existing
    /// manual/ai rows are never overwritten.
    /// </summary>
    internal static async Task EnsureTextScanned(AfsanDbContext db, Guid worldId, Chapter chapter, CancellationToken ct)
    {
        string? text = null;
        if (!string.IsNullOrWhiteSpace(chapter.ContentJson))
        {
            try
            {
                using var json = JsonDocument.Parse(chapter.ContentJson);
                if (LoreDocument.TryRead(json.RootElement, out var document))
                    text = document.Text;
            }
            catch (JsonException)
            {
                text = null;
            }
        }

        await SyncFromChapterSave(db, worldId, chapter.StoryId, chapter.Id, chapter.PovCharacterId, text, ct);
        if (!db.ChangeTracker.HasChanges()) return;
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            // Another request populated the cast at the same moment; its rows win.
            db.ChangeTracker.Clear();
        }
    }

    internal static IQueryable<ChapterCharacterArc> ActiveArcs(AfsanDbContext db, Guid worldId, Guid chapterId) =>
        db.ChapterCharacterArcs.Where(x => x.WorldId == worldId && x.ChapterId == chapterId && x.IsActive);

    internal static async Task DeactivateForChapters(AfsanDbContext db, Guid worldId, IEnumerable<Guid> chapterIds,
        CancellationToken ct)
    {
        var ids = chapterIds as ICollection<Guid> ?? chapterIds.ToArray();
        if (ids.Count == 0) return;
        foreach (var arc in await db.ChapterCharacterArcs
            .Where(x => x.WorldId == worldId && x.IsActive && ids.Contains(x.ChapterId)).ToListAsync(ct))
            arc.IsActive = false;
    }

    private static ChapterCharacterArc NewArc(Guid worldId, Guid storyId, Guid chapterId, Guid characterId,
        string role, string source, DateTime now) => new()
    {
        Id = Guid.NewGuid(),
        WorldId = worldId,
        StoryId = storyId,
        ChapterId = chapterId,
        CharacterId = characterId,
        Role = role,
        Source = source,
        UpdatedAtUtc = now,
        IsActive = true
    };

    private static string Truncate(string value, int max) =>
        value.Length <= max ? value : value[..(char.IsLowSurrogate(value[max]) ? max - 1 : max)];
}
