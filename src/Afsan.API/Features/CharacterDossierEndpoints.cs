using System.Security.Claims;
using System.Text.Json;
using Afsan.Application.Lore;
using Afsan.Domain.Entities;
using Afsan.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using static Afsan.API.Features.WorldEndpoints;

namespace Afsan.API.Features;

/// <summary>
/// One aggregated read for the story studio's Character Codex: identity, relations, chapter arc and appearances.
/// </summary>
public static class CharacterDossierEndpoints
{
    public static void MapCharacterDossier(this WebApplication app) =>
        app.MapGroup("/api/worlds/{worldId:guid}").RequireAuthorization()
            .MapGet("/characters/{characterId:guid}/dossier", GetDossier);

    private static readonly Dictionary<string, int> RoleStrength = new(StringComparer.Ordinal)
    {
        [ChapterCastSync.RolePov] = 0,
        [ChapterCastSync.RolePresent] = 1,
        [ChapterCastSync.RoleMentioned] = 2
    };

    private static async Task<IResult> GetDossier(Guid worldId, Guid characterId, Guid? chapterId, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct)
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        var character = await db.Characters.AsNoTracking().Include(c => c.HomePlace)
            .SingleOrDefaultAsync(c => c.WorldId == worldId && c.Id == characterId, ct);
        if (character is null) return Results.NotFound();
        var key = new EntityKey(WorldEntityType.Character, characterId);

        // Relations: semantic edges from either side, plus faction memberships.
        var edges = await ConnectedLore.Relations(db, worldId, key).AsNoTracking()
            .OrderBy(r => r.Label).ThenBy(r => r.Id).ToListAsync(ct);
        var otherKeys = edges.Select(r => r.SourceType == key.Type && r.SourceId == key.Id
            ? new EntityKey(r.TargetType, r.TargetId)
            : new EntityKey(r.SourceType, r.SourceId)).ToList();
        var resolved = await ConnectedLore.Resolve(db, worldId, otherKeys, ct);
        var relations = edges.Zip(otherKeys).Select(pair =>
        {
            var (edge, other) = pair;
            if (!resolved.TryGetValue(other, out var target)) return null;
            var outgoing = edge.SourceType == key.Type && edge.SourceId == key.Id;
            return new
            {
                relationId = edge.Id,
                targetId = target.Id,
                targetName = target.Name,
                targetType = (int)target.Type,
                targetParentId = target.ParentId,
                targetAvatarUrl = target.AvatarUrl,
                targetSubtitle = target.Subtitle,
                relationLabel = string.IsNullOrWhiteSpace(edge.Label) ? edge.RelationType : edge.Label,
                relationType = edge.RelationType,
                isBidirectional = edge.IsBidirectional,
                direction = edge.IsBidirectional ? "both" : outgoing ? "out" : "in"
            };
        }).Where(x => x is not null).ToList();

        var factions = await db.FactionMemberships.AsNoTracking()
            .Where(m => m.CharacterId == characterId && m.Faction.WorldId == worldId)
            .OrderBy(m => m.Faction.Name).ThenBy(m => m.FactionId)
            .Select(m => new { id = m.FactionId, name = m.Faction.Name, avatarUrl = m.Faction.AvatarUrl, role = m.Role })
            .ToListAsync(ct);

        // Current chapter arc and the most recent earlier appearance in the same story.
        object? currentChapterArc = null;
        object? lastSeen = null;
        object? relationToPov = null;
        Guid? currentStoryId = null;
        if (chapterId is { } chId)
        {
            var chapter = await db.Chapters.AsNoTracking()
                .Where(c => c.WorldId == worldId && c.Id == chId && c.IsActive)
                .Select(c => new { c.Id, c.StoryId, c.OrderIndex, c.PovCharacterId })
                .SingleOrDefaultAsync(ct);
            if (chapter is not null)
            {
                currentStoryId = chapter.StoryId;
                if (chapter.PovCharacterId is { } povId && povId != characterId)
                {
                    // Reuse the edges already loaded: any semantic relation between this character and the chapter's POV.
                    var toPov = relations.Where(r => r!.targetType == (int)WorldEntityType.Character && r.targetId == povId).ToList();
                    if (toPov.Count > 0)
                        relationToPov = new
                        {
                            povId,
                            povName = toPov[0]!.targetName,
                            povAvatarUrl = toPov[0]!.targetAvatarUrl,
                            labels = toPov.Select(r => new { relationLabel = r!.relationLabel, direction = r.direction }).ToList()
                        };
                }
                var currentArc = await ChapterCastSync.ActiveArcs(db, worldId, chapter.Id).AsNoTracking()
                    .Where(a => a.CharacterId == characterId)
                    .Select(a => new { a.Role, a.EmotionalState, a.ArcNote, a.Source, a.Version })
                    .SingleOrDefaultAsync(ct);
                if (currentArc is not null)
                    currentChapterArc = new
                    {
                        role = currentArc.Role, emotionalState = currentArc.EmotionalState, arcNote = currentArc.ArcNote,
                        source = currentArc.Source, version = WorldEndpoints.Version(currentArc.Version)
                    };
                lastSeen = await db.ChapterCharacterArcs.AsNoTracking()
                    .Where(a => a.WorldId == worldId && a.IsActive && a.CharacterId == characterId
                        && a.Chapter!.IsActive && a.Chapter.StoryId == chapter.StoryId
                        && a.Chapter.OrderIndex < chapter.OrderIndex)
                    .OrderByDescending(a => a.Chapter!.OrderIndex)
                    .Select(a => new
                    {
                        chapterId = a.ChapterId,
                        chapterTitle = a.Chapter!.Title,
                        orderIndex = a.Chapter.OrderIndex,
                        role = a.Role,
                        emotionalState = a.EmotionalState,
                        arcNote = a.ArcNote
                    })
                    .FirstOrDefaultAsync(ct);
            }
        }

        // Appearances: cast rows, plus POV/@mention chapters that never got a cast row.
        var castRows = await db.ChapterCharacterArcs.AsNoTracking()
            .Where(a => a.WorldId == worldId && a.IsActive && a.CharacterId == characterId)
            .Select(a => new { a.ChapterId, a.Role })
            .ToListAsync(ct);
        var mentionedChapterIds = db.EntityMentions.AsNoTracking()
            .Where(m => m.WorldId == worldId && m.TargetType == WorldEntityType.Character && m.TargetId == characterId
                && m.SourceType == WorldEntityType.Chapter)
            .Select(m => m.SourceId);
        var castChapterIds = castRows.Select(a => a.ChapterId).Distinct().ToArray();
        var chapters = await db.Chapters.AsNoTracking()
            .Where(c => c.WorldId == worldId && c.IsActive && c.Story!.IsActive
                && (castChapterIds.Contains(c.Id) || c.PovCharacterId == characterId || mentionedChapterIds.Contains(c.Id)))
            .Select(c => new
            {
                c.Id, c.Title, c.OrderIndex, c.StoryId, StoryTitle = c.Story!.Title, c.PovCharacterId
            })
            .ToListAsync(ct);
        var roleByChapter = castRows.GroupBy(a => a.ChapterId)
            .ToDictionary(g => g.Key, g => g.OrderBy(a => RoleStrength.GetValueOrDefault(a.Role, 9)).First().Role);
        var appearances = chapters
            .Select(c => new
            {
                storyId = c.StoryId,
                storyTitle = c.StoryTitle,
                chapterId = c.Id,
                chapterTitle = c.Title,
                orderIndex = c.OrderIndex,
                role = c.PovCharacterId == characterId
                    ? ChapterCastSync.RolePov
                    : roleByChapter.GetValueOrDefault(c.Id, ChapterCastSync.RoleMentioned)
            })
            .OrderBy(a => a.storyId == currentStoryId ? 0 : 1)
            .ThenBy(a => a.storyTitle, StringComparer.Ordinal)
            .ThenBy(a => a.storyId)
            .ThenBy(a => a.orderIndex)
            .ToList();

        return Results.Ok(new
        {
            id = character.Id,
            name = character.Name,
            aliases = character.Aliases,
            avatarUrl = character.AvatarUrl,
            roleOrTitle = character.Subtitle,
            shortBio = character.Summary,
            fullDescription = Description(character),
            attributes = Attributes(character.AttributesJson),
            home = character.HomePlace is { } place && place.WorldId == worldId ? new { id = place.Id, name = place.Name } : null,
            factions,
            relations,
            version = WorldEndpoints.Version(character.Version),
            status = character.Status,
            tier = character.Tier,
            continuityNote = character.ContinuityNote,
            characterArc = CharacterArcContent.Read(character.ArcJson),
            voice = CharacterProfileContent.ReadVoice(character.VoiceJson),
            publicMask = character.PublicMask,
            hiddenTruth = character.HiddenTruth,
            relationToPov,
            currentChapterArc,
            lastSeen,
            appearances,
            appearanceCount = appearances.Count
        });
    }

    private static string? Description(Character character)
    {
        if (ConnectedLore.ReadJson(character.ContentJson) is { } json && LoreDocument.TryRead(json, out var document)
            && !string.IsNullOrWhiteSpace(document.Text))
            return document.Text.Trim();
        return string.IsNullOrWhiteSpace(character.Notes) ? null : character.Notes.Trim();
    }

    private static List<object> Attributes(string? raw)
    {
        var list = new List<object>();
        if (ConnectedLore.ReadJson(raw) is not { ValueKind: JsonValueKind.Array } items) return list;
        foreach (var item in items.EnumerateArray())
        {
            if (item.ValueKind != JsonValueKind.Object) continue;
            var key = item.TryGetProperty("key", out var k) && k.ValueKind == JsonValueKind.String ? k.GetString() : null;
            var value = item.TryGetProperty("value", out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
            if (string.IsNullOrWhiteSpace(key)) continue;
            list.Add(new { key = key.Trim(), value = value?.Trim() ?? "" });
        }
        return list;
    }
}
