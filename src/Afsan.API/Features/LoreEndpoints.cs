using System.Security.Claims;
using System.Text.Json;
using Afsan.Domain.Entities;
using Afsan.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using static Afsan.API.Features.WorldEndpoints;

namespace Afsan.API.Features;

public static class LoreEndpoints
{
    public sealed record MembershipWrite(Guid FactionId, string? Role);
    public record LoreWrite(string? Name, string[]? Aliases, string? Summary, string? Notes,
        Guid? LocationId, string? Version, MembershipWrite?[]? Memberships,
        JsonElement? ContentJson, JsonElement? AttributesJson, string? Subtitle = null);
    public sealed record CharacterWrite(string? Name, string[]? Aliases, string? Summary, string? Notes,
        Guid? LocationId, string? Version, MembershipWrite?[]? Memberships,
        JsonElement? ContentJson, JsonElement? AttributesJson, string? Subtitle = null, JsonElement CharacterArc = default,
        string? Status = null, string? Tier = null, string? PublicMask = null, string? HiddenTruth = null,
        JsonElement Voice = default, JsonElement Traits = default)
        : LoreWrite(Name, Aliases, Summary, Notes, LocationId, Version, Memberships, ContentJson, AttributesJson, Subtitle);
    public sealed record CharacterArcPatch(string? Version, JsonElement CharacterArc);
    public sealed record CharacterArchivePatch(string? Version, bool IsArchived);
    /// <summary>Story studio quick update. Null = unchanged; <c>""</c> clears the continuity note.</summary>
    public sealed record CharacterQuickNotePatch(string? Version, string? ContinuityNote = null, string? Status = null);
    internal const int ContinuityNoteLength = 2000;

    private sealed record Named(Guid Id, string Name);

    public static void MapLore(this WebApplication app)
    {
        var world = app.MapGroup("/api/worlds/{worldId:guid}").RequireAuthorization();
        var characters = world.MapGroup("/characters");
        characters.MapGet("", ListCharacters);
        characters.MapPost("", CreateCharacter);
        characters.MapGet("/{id:guid}", GetCharacter);
        characters.MapPut("/{id:guid}", UpdateCharacter);
        characters.MapPatch("/{id:guid}", PatchCharacterArc);
        characters.MapPatch("/{id:guid}/archive", PatchCharacterArchive);
        characters.MapPatch("/{id:guid}/quick-note", PatchCharacterQuickNote);
        characters.MapDelete("/{id:guid}", DeleteCharacter);
        var factions = world.MapGroup("/factions");
        factions.MapGet("", ListFactions);
        factions.MapPost("", CreateFaction);
        factions.MapGet("/{id:guid}", GetFaction);
        factions.MapPut("/{id:guid}", UpdateFaction);
        factions.MapDelete("/{id:guid}", DeleteFaction);
    }

    private static async Task<IResult> ListCharacters(Guid worldId, ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct)
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        var rows = await db.Characters.AsNoTracking().Where(c => c.WorldId == worldId)
            .OrderBy(c => c.Name).ThenBy(c => c.Id)
            .Select(c => new
            {
                c.Id, c.Name, c.Aliases, c.Summary, c.Subtitle, c.AvatarUrl, c.Status, c.Tier, c.IsArchived, c.Notes,
                c.HomePlaceId, HomePlaceName = c.HomePlace != null && c.HomePlace.WorldId == worldId ? c.HomePlace.Name : null,
                c.AttributesJson, c.VoiceJson, c.TraitsJson, c.ArcJson, c.PublicMask, c.HiddenTruth
            }).ToListAsync(ct);

        var factions = (await db.FactionMemberships.AsNoTracking()
                .Where(m => m.Character.WorldId == worldId && m.Faction.WorldId == worldId)
                .OrderBy(m => m.Faction.Name).ThenBy(m => m.FactionId)
                .Select(m => new { m.CharacterId, m.FactionId, m.Faction.Name, m.Role }).ToListAsync(ct))
            .ToLookup(m => m.CharacterId, m => new { id = m.FactionId, name = m.Name, role = m.Role });
        var appearances = await AppearanceCounts(db, worldId, ct);

        return Results.Ok(rows.Select(c =>
        {
            var arc = CharacterArcContent.Read(c.ArcJson);
            var voice = CharacterProfileContent.ReadVoice(c.VoiceJson);
            var traits = CharacterProfileContent.ReadTraits(c.TraitsJson);
            var memberships = factions[c.Id].ToList();
            var appearanceCount = appearances.GetValueOrDefault(c.Id);
            var completeness = CharacterCompleteness.Score(new(c.AvatarUrl, c.Subtitle, c.Summary, c.Notes,
                c.HomePlaceName is not null, memberships.Count, FilledAttributes(c.AttributesJson), voice, traits, arc,
                c.PublicMask, c.HiddenTruth, appearanceCount));
            return new
            {
                c.Id, c.Name, c.Aliases, c.Summary, c.Subtitle, c.AvatarUrl, c.Status, c.Tier, c.IsArchived,
                homePlaceId = c.HomePlaceName is null ? null : c.HomePlaceId, c.HomePlaceName, factions = memberships,
                appearanceCount, arcType = arc?.ArcType,
                completenessScore = completeness.Score, completenessTier = completeness.Tier, completenessMissing = completeness.Missing
            };
        }).ToList());
    }

    /// <summary>
    /// Distinct chapters per character, using the Codex dossier definition: active cast rows, POV, or chapter @-mentions,
    /// on active chapters of active stories.
    /// </summary>
    private static async Task<Dictionary<Guid, int>> AppearanceCounts(AfsanDbContext db, Guid worldId, CancellationToken ct)
    {
        var chapters = db.Chapters.AsNoTracking().Where(c => c.WorldId == worldId && c.IsActive && c.Story!.IsActive).Select(c => c.Id);
        var cast = await db.ChapterCharacterArcs.AsNoTracking()
            .Where(a => a.WorldId == worldId && a.IsActive && chapters.Contains(a.ChapterId))
            .Select(a => new { a.CharacterId, a.ChapterId }).ToListAsync(ct);
        var pov = await db.Chapters.AsNoTracking()
            .Where(c => c.WorldId == worldId && c.IsActive && c.Story!.IsActive && c.PovCharacterId != null)
            .Select(c => new { CharacterId = c.PovCharacterId!.Value, ChapterId = c.Id }).ToListAsync(ct);
        var mentions = await db.EntityMentions.AsNoTracking()
            .Where(m => m.WorldId == worldId && m.TargetType == WorldEntityType.Character && m.SourceType == WorldEntityType.Chapter
                && chapters.Contains(m.SourceId))
            .Select(m => new { CharacterId = m.TargetId, ChapterId = m.SourceId }).ToListAsync(ct);
        return cast.Concat(pov).Concat(mentions).Distinct()
            .GroupBy(pair => pair.CharacterId).ToDictionary(group => group.Key, group => group.Count());
    }

    private static int FilledAttributes(string? stored)
    {
        if (string.IsNullOrEmpty(stored)) return 0;
        try
        {
            using var document = JsonDocument.Parse(stored);
            return document.RootElement.ValueKind != JsonValueKind.Array ? 0 : document.RootElement.EnumerateArray().Count(item =>
                item.ValueKind == JsonValueKind.Object && item.TryGetProperty("value", out var value)
                && value.ValueKind == JsonValueKind.String && !string.IsNullOrWhiteSpace(value.GetString()));
        }
        catch (JsonException) { return 0; }
    }

    private static async Task<IResult> ListFactions(Guid worldId, ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct)
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        return Results.Ok(await db.Factions.AsNoTracking().Where(f => f.WorldId == worldId)
            .OrderBy(f => f.Name).ThenBy(f => f.Id).Select(f => new { f.Id, f.Name, f.Aliases, f.Summary, f.Subtitle, f.AvatarUrl }).ToListAsync(ct));
    }

    private static async Task<IResult> GetCharacter(Guid worldId, Guid id, ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct)
    {
        var character = await OwnedCharacters(db, user.UserId(), worldId).AsNoTracking().Include(c => c.HomePlace)
            .SingleOrDefaultAsync(c => c.Id == id, ct);
        if (character is null) return Results.NotFound();
        var connections = await ConnectedLore.ReadLinks(db, worldId, new(WorldEntityType.Character, id), ct);
        var memberships = await db.FactionMemberships.AsNoTracking()
            .Where(m => m.CharacterId == id && m.Faction.WorldId == worldId).OrderBy(m => m.Faction.Name).ThenBy(m => m.FactionId)
            .Select(m => new { id = m.FactionId, m.Faction.Name, m.Role }).ToListAsync(ct);
        var appearances = await ConnectedLore.Appearances(db, worldId, new(WorldEntityType.Character, id), ct);
        return Results.Ok(new
        {
            character.Id, character.Name, character.Aliases, character.Summary, character.Subtitle, character.Notes, version = Version(character.Version),
            location = character.HomePlace is { } place && place.WorldId == worldId ? new Named(place.Id, place.Name) : null,
            memberships, characterArc = CharacterArcContent.Read(character.ArcJson), character.AvatarUrl, contentJson = ConnectedLore.ReadJson(character.ContentJson),
            attributesJson = ConnectedLore.ReadJson(character.AttributesJson), connections.Relations, connections.MentionedIn,
            appearances, character.Status, character.Tier, character.IsArchived,
            voice = CharacterProfileContent.ReadVoice(character.VoiceJson), traits = CharacterProfileContent.ReadTraits(character.TraitsJson),
            character.PublicMask, character.HiddenTruth
        });
    }

    private static async Task<IResult> GetFaction(Guid worldId, Guid id, ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct)
    {
        var faction = await OwnedFactions(db, user.UserId(), worldId).AsNoTracking().Include(f => f.BasePlace)
            .SingleOrDefaultAsync(f => f.Id == id, ct);
        if (faction is null) return Results.NotFound();
        var connections = await ConnectedLore.ReadLinks(db, worldId, new(WorldEntityType.Group, id), ct);
        var members = await db.FactionMemberships.AsNoTracking()
            .Where(m => m.FactionId == id && m.Character.WorldId == worldId).OrderBy(m => m.Character.Name).ThenBy(m => m.CharacterId)
            .Select(m => new { id = m.CharacterId, m.Character.Name, m.Role }).ToListAsync(ct);
        var appearances = await ConnectedLore.Appearances(db, worldId, new(WorldEntityType.Group, id), ct);
        return Results.Ok(new
        {
            faction.Id, faction.Name, faction.Aliases, faction.Summary, faction.Subtitle, faction.Notes, version = Version(faction.Version),
            location = faction.BasePlace is { } place && place.WorldId == worldId ? new Named(place.Id, place.Name) : null,
            members, faction.AvatarUrl, contentJson = ConnectedLore.ReadJson(faction.ContentJson),
            attributesJson = ConnectedLore.ReadJson(faction.AttributesJson), connections.Relations, connections.MentionedIn,
            appearances
        });
    }

    private static Task<IResult> CreateCharacter(Guid worldId, CharacterWrite input, ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct) =>
        InTransaction(db, async () =>
        {
            if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
            if (!ValidFields(input) || !ValidMemberships(input.Memberships)) return InvalidFields();
            if (!ValidDepth(input)) return InvalidDepth();
            var memberships = Memberships(input);
            if (!await CanUsePlace(db, worldId, input.LocationId, ct) || !await CanUseFactions(db, worldId, memberships, ct))
                return InvalidLinks();
            var character = new Character { Id = Guid.NewGuid(), WorldId = worldId };
            if (!ApplyArc(character, input.CharacterArc)) return InvalidArc();
            if (!ApplyDepth(character, input)) return InvalidDepth();
            Apply(character, input);
            if (!await ConnectedLore.Apply(db, worldId, new(WorldEntityType.Character, character.Id), character,
                input.Summary, input.ContentJson, input.AttributesJson, ct)) return ConnectedLore.Invalid();
            db.Characters.Add(character);
            db.FactionMemberships.AddRange(memberships.Select(item => NewMembership(character.Id, item.Key, item.Value)));
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/worlds/{worldId}/characters/{character.Id}", new { character.Id });
        }, ct);

    private static Task<IResult> UpdateCharacter(Guid worldId, Guid id, CharacterWrite input, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        var character = await OwnedCharacters(db, user.UserId(), worldId).SingleOrDefaultAsync(c => c.Id == id, ct);
        if (character is null) return Results.NotFound();
        if (input.Version != Version(character.Version)) return Stale();
        if (!ValidFields(input) || !ValidMemberships(input.Memberships)) return InvalidFields();
        if (!ValidDepth(input)) return InvalidDepth();
        var memberships = Memberships(input);
        if (!await CanUsePlace(db, worldId, input.LocationId, ct) || !await CanUseFactions(db, worldId, memberships, ct))
            return InvalidLinks();

        if (!ApplyArc(character, input.CharacterArc)) return InvalidArc();
        if (!ApplyDepth(character, input)) return InvalidDepth();
        Apply(character, input);
        if (!await ConnectedLore.Apply(db, worldId, new(WorldEntityType.Character, id), character,
            input.Summary, input.ContentJson, input.AttributesJson, ct)) return ConnectedLore.Invalid();
        // Advance the character's version even when the only edits are memberships.
        db.Entry(character).Property(c => c.UpdatedAt).IsModified = true;
        var original = await db.FactionMemberships.Where(m => m.CharacterId == id).ToListAsync(ct);
        foreach (var membership in original)
        {
            if (memberships.Remove(membership.FactionId, out var role)) membership.Role = role;
            else db.FactionMemberships.Remove(membership);
        }
        db.FactionMemberships.AddRange(memberships.Select(item => NewMembership(id, item.Key, item.Value)));
        return await TrySave(db, ct) ? Results.NoContent() : Stale();
    }, ct);

    private static Task<IResult> PatchCharacterArc(Guid worldId, Guid id, CharacterArcPatch input, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        var character = await OwnedCharacters(db, user.UserId(), worldId).SingleOrDefaultAsync(c => c.Id == id, ct);
        if (character is null) return Results.NotFound();
        if (input.Version != Version(character.Version)) return Stale();
        if (!CharacterArcContent.TryWrite(input.CharacterArc, character.ArcJson, out var arc)) return InvalidArc();

        character.ArcJson = arc;
        character.UpdatedAt = DateTimeOffset.UtcNow;
        db.Entry(character).Property(c => c.UpdatedAt).IsModified = true;
        return await TrySave(db, ct)
            ? Results.Ok(new { version = Version(character.Version), characterArc = CharacterArcContent.Read(arc) })
            : Stale();
    }, ct);

    private static Task<IResult> PatchCharacterQuickNote(Guid worldId, Guid id, CharacterQuickNotePatch input, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        var character = await OwnedCharacters(db, user.UserId(), worldId).SingleOrDefaultAsync(c => c.Id == id, ct);
        if (character is null) return Results.NotFound();
        if (input.Version != Version(character.Version)) return Stale();
        if (input.ContinuityNote is null && input.Status is null) return InvalidQuickNote();
        if (input.Status is not null && !CharacterProfileContent.Statuses.Contains(input.Status)) return InvalidQuickNote();
        if (input.ContinuityNote?.Trim().Length > ContinuityNoteLength) return InvalidQuickNote();

        if (input.ContinuityNote is not null) character.ContinuityNote = Blank(input.ContinuityNote);
        if (input.Status is not null) character.Status = input.Status;
        character.UpdatedAt = DateTimeOffset.UtcNow;
        db.Entry(character).Property(c => c.UpdatedAt).IsModified = true;
        return await TrySave(db, ct)
            ? Results.Ok(new { version = Version(character.Version), continuityNote = character.ContinuityNote, character.Status })
            : Stale();
    }, ct);

    private static Task<IResult> PatchCharacterArchive(Guid worldId, Guid id, CharacterArchivePatch input, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        var character = await OwnedCharacters(db, user.UserId(), worldId).SingleOrDefaultAsync(c => c.Id == id, ct);
        if (character is null) return Results.NotFound();
        if (input.Version != Version(character.Version)) return Stale();

        character.IsArchived = input.IsArchived;
        character.UpdatedAt = DateTimeOffset.UtcNow;
        db.Entry(character).Property(c => c.UpdatedAt).IsModified = true;
        return await TrySave(db, ct)
            ? Results.Ok(new { version = Version(character.Version), character.IsArchived })
            : Stale();
    }, ct);

    private static async Task<IResult> DeleteCharacter(Guid worldId, Guid id, HttpContext context, AfsanDbContext db,
        IllustrationFiles files, CancellationToken ct)
    {
        var uid = context.User.UserId();
        var stored = new List<string>();
        var result = await DeleteCharacterCore(worldId, id, context, db, stored, ct);
        if (result is IStatusCodeHttpResult { StatusCode: >= 200 and < 300 })
            foreach (var file in stored) files.TryDelete(uid, file);
        return result;
    }

    private static Task<IResult> DeleteCharacterCore(Guid worldId, Guid id, HttpContext context, AfsanDbContext db,
        List<string> stored, CancellationToken ct) => InTransaction(db, async () =>
    {
        stored.Clear();
        var character = await OwnedCharacters(db, context.User.UserId(), worldId).SingleOrDefaultAsync(c => c.Id == id, ct);
        if (character is null) return Results.NotFound();
        if (context.Request.Headers.IfMatch.ToString() != Version(character.Version)) return Stale();
        await ConnectedLore.RemoveConnections(db, worldId, new(WorldEntityType.Character, id), ct);
        // Lookbook rows are FK-Restrict; collect their files (and the active avatar's) to delete after commit.
        var lookbook = await db.CharacterAvatars.Where(a => a.WorldId == worldId && a.CharacterId == id).ToListAsync(ct);
        stored.AddRange(lookbook.Select(a => a.StoredFile));
        if (ConnectedLoreEndpoints.AvatarFile(character.AvatarUrl) is { } active && !stored.Contains(active)) stored.Add(active);
        db.CharacterAvatars.RemoveRange(lookbook);
        // ChapterCharacterArc.CharacterId is FK-Restrict, so cast rows (active or not) must go first.
        // Chapter.PovCharacterId is SetNull and is cleared by the database.
        db.ChapterCharacterArcs.RemoveRange(await db.ChapterCharacterArcs
            .Where(a => a.WorldId == worldId && a.CharacterId == id).ToListAsync(ct));
        db.Characters.Remove(character);
        return await TrySave(db, ct) ? Results.NoContent() : Stale();
    }, ct);

    private static Task<IResult> CreateFaction(Guid worldId, LoreWrite input, ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct) =>
        InTransaction(db, async () =>
        {
            if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
            if (!ValidFields(input) || input.Memberships is { Length: > 0 }) return InvalidFields();
            if (!await CanUsePlace(db, worldId, input.LocationId, ct)) return InvalidLinks();
            var faction = new Faction { Id = Guid.NewGuid(), WorldId = worldId };
            Apply(faction, input);
            if (!await ConnectedLore.Apply(db, worldId, new(WorldEntityType.Group, faction.Id), faction,
                input.Summary, input.ContentJson, input.AttributesJson, ct)) return ConnectedLore.Invalid();
            db.Factions.Add(faction);
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/worlds/{worldId}/factions/{faction.Id}", new { faction.Id });
        }, ct);

    private static Task<IResult> UpdateFaction(Guid worldId, Guid id, LoreWrite input, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        var faction = await OwnedFactions(db, user.UserId(), worldId).SingleOrDefaultAsync(f => f.Id == id, ct);
        if (faction is null) return Results.NotFound();
        if (input.Version != Version(faction.Version)) return Stale();
        if (!ValidFields(input) || input.Memberships is { Length: > 0 }) return InvalidFields();
        if (!await CanUsePlace(db, worldId, input.LocationId, ct)) return InvalidLinks();
        Apply(faction, input);
        if (!await ConnectedLore.Apply(db, worldId, new(WorldEntityType.Group, id), faction,
            input.Summary, input.ContentJson, input.AttributesJson, ct)) return ConnectedLore.Invalid();
        return await TrySave(db, ct) ? Results.NoContent() : Stale();
    }, ct);

    private static Task<IResult> DeleteFaction(Guid worldId, Guid id, HttpContext context, AfsanDbContext db, CancellationToken ct) =>
        InTransaction(db, async () =>
        {
            var faction = await OwnedFactions(db, context.User.UserId(), worldId).SingleOrDefaultAsync(f => f.Id == id, ct);
            if (faction is null) return Results.NotFound();
            if (context.Request.Headers.IfMatch.ToString() != Version(faction.Version)) return Stale();
            var members = db.FactionMemberships.Where(m => m.FactionId == id);
            var now = DateTimeOffset.UtcNow;
            await db.Characters.Where(c => c.WorldId == worldId && members.Any(m => m.CharacterId == c.Id))
                .ExecuteUpdateAsync(setters => setters.SetProperty(c => c.UpdatedAt, now), ct);
            await members.ExecuteDeleteAsync(ct);
            await ConnectedLore.RemoveConnections(db, worldId, new(WorldEntityType.Group, id), ct);
            db.Factions.Remove(faction);
            return await TrySave(db, ct) ? Results.NoContent() : Stale();
        }, ct);

    private static IQueryable<Character> OwnedCharacters(AfsanDbContext db, Guid uid, Guid worldId) =>
        db.Characters.Where(c => c.WorldId == worldId && OwnedWorlds(db, uid).Any(w => w.Id == c.WorldId));
    private static IQueryable<Faction> OwnedFactions(AfsanDbContext db, Guid uid, Guid worldId) =>
        db.Factions.Where(f => f.WorldId == worldId && OwnedWorlds(db, uid).Any(w => w.Id == f.WorldId));
    private static async Task<bool> CanUsePlace(AfsanDbContext db, Guid worldId, Guid? id, CancellationToken ct) =>
        id is null || await db.Places.AnyAsync(p => p.Id == id && p.WorldId == worldId, ct);
    private static async Task<bool> CanUseFactions(AfsanDbContext db, Guid worldId, Dictionary<Guid, string> links, CancellationToken ct)
    {
        if (links.Count == 0) return true;
        var ids = links.Keys.ToArray();
        return await db.Factions.CountAsync(f => f.WorldId == worldId && ids.Contains(f.Id), ct) == ids.Length;
    }

    private static bool ValidFields(LoreWrite input) => ValidName(input.Name) &&
        input.Summary?.Trim().Length is not > 500 && input.Subtitle?.Trim().Length is not > 500 &&
        input.Notes is not { Length: > 16000 } &&
        (input.Aliases is null || input.Aliases.Length <= 20 && input.Aliases.All(ValidName));
    private static bool ValidMemberships(MembershipWrite?[]? links) => links is null ||
        links.Length <= 100 && links.All(link => link is not null && link.FactionId != Guid.Empty && link.Role?.Trim().Length is not > 160) &&
        links.Select(link => link!.FactionId).Distinct().Count() == links.Length;
    private static Dictionary<Guid, string> Memberships(LoreWrite input) =>
        (input.Memberships ?? []).ToDictionary(link => link!.FactionId, link => link!.Role?.Trim() ?? "");
    private static FactionMembership NewMembership(Guid characterId, Guid factionId, string role) =>
        new() { CharacterId = characterId, FactionId = factionId, Role = role };
    private static string[] Aliases(LoreWrite input) =>
        (input.Aliases ?? []).Select(alias => alias.Trim()).Distinct(StringComparer.Ordinal).ToArray();

    private static void Apply(Character character, LoreWrite input)
    {
        character.Name = input.Name!.Trim();
        character.Aliases = Aliases(input);
        if (input.Subtitle is not null) character.Subtitle = input.Subtitle.Trim();
        if (input.Notes is not null) character.Notes = input.Notes;
        character.HomePlaceId = input.LocationId;
        character.UpdatedAt = DateTimeOffset.UtcNow;
    }

    private static void Apply(Faction faction, LoreWrite input)
    {
        faction.Name = input.Name!.Trim();
        faction.Aliases = Aliases(input);
        if (input.Subtitle is not null) faction.Subtitle = input.Subtitle.Trim();
        if (input.Notes is not null) faction.Notes = input.Notes;
        faction.BasePlaceId = input.LocationId;
    }

    private static bool ApplyArc(Character character, JsonElement input)
    {
        if (input.ValueKind == JsonValueKind.Undefined) return true;
        if (!CharacterArcContent.TryWrite(input, null, out var arc)) return false;
        character.ArcJson = arc;
        return true;
    }

    private static bool ValidDepth(CharacterWrite input) =>
        (input.Status is null || CharacterProfileContent.Statuses.Contains(input.Status)) &&
        (input.Tier is null || CharacterProfileContent.Tiers.Contains(input.Tier)) &&
        input.PublicMask?.Trim().Length is not > CharacterProfileContent.MaskLength &&
        input.HiddenTruth?.Trim().Length is not > CharacterProfileContent.MaskLength;

    /// <summary>Applies status/tier/voice/traits/mask. Null strings and undefined JSON keep the stored value.</summary>
    private static bool ApplyDepth(Character character, CharacterWrite input)
    {
        if (!CharacterProfileContent.TryWriteVoice(input.Voice, character.VoiceJson, out var voice) ||
            !CharacterProfileContent.TryWriteTraits(input.Traits, character.TraitsJson, out var traits)) return false;
        character.VoiceJson = voice;
        character.TraitsJson = traits;
        if (input.Status is not null) character.Status = input.Status;
        if (input.Tier is not null) character.Tier = input.Tier;
        if (input.PublicMask is not null) character.PublicMask = Blank(input.PublicMask);
        if (input.HiddenTruth is not null) character.HiddenTruth = Blank(input.HiddenTruth);
        return true;
    }

    private static string? Blank(string value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static IResult InvalidDepth() => Results.BadRequest(new { message = "وضعیت، سطح، صدا، ویژگی‌های شخصیتی یا نقاب و راز شخصیت نامعتبر است." });
    private static IResult InvalidQuickNote() => Results.BadRequest(new { message = "یادداشت پیوستگی یا وضعیت نامعتبر است." });
    private static IResult InvalidArc() => Results.BadRequest(new { message = "اطلاعات قوس شخصیت نامعتبر است." });
    private static IResult InvalidFields() => Results.BadRequest(new { message = "نام، توضیحات یا عضویت‌ها نامعتبر است." });
    private static IResult InvalidLinks() => Results.BadRequest(new { message = "مکان و گروه‌ها باید در همین جهان باشند." });
}
