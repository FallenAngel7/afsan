using System.Security.Claims;
using Afsan.Application.Lore;
using Afsan.Domain.Entities;
using Afsan.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using static Afsan.API.Features.WorldEndpoints;

namespace Afsan.API.Features;

public static class ConnectedLoreEndpoints
{
    public sealed record RelationWrite(WorldEntityType TargetType, Guid TargetId, string? RelationType,
        string? Label, bool IsBidirectional, string? Notes, bool ReverseDirection = false,
        string? StylePreset = null, string? Color = null, double? StartSortOrder = null, double? EndSortOrder = null);
    public sealed record SummaryWrite(string? Summary);

    public static void MapConnectedLore(this WebApplication app)
    {
        var entities = app.MapGroup("/api/worlds/{worldId:guid}/entities").RequireAuthorization();
        entities.MapGet("/search", Search);
        var entity = entities.MapGroup("/{type}/{id:guid}");
        entity.MapGet("/relations", List);
        entity.MapPost("/relations", (Guid worldId, WorldEntityType type, Guid id, RelationWrite input, ClaimsPrincipal user,
            AfsanDbContext db, CancellationToken ct) => Write(worldId, type, id, null, input, user, db, ct));
        entity.MapPut("/relations/{relationId:guid}", (Guid worldId, WorldEntityType type, Guid id, Guid relationId,
            RelationWrite input, ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct) =>
            Write(worldId, type, id, relationId, input, user, db, ct));
        entity.MapDelete("/relations/{relationId:guid}", Deactivate);
        entity.MapGet("/avatar", GetAvatar);
        entity.MapPost("/avatar", UploadAvatar);
        entity.MapPatch("/summary", UpdateSummary);
    }

    private static async Task<IResult> Search(Guid worldId, string? q, string? types, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct)
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        var term = (q ?? "").Trim().Replace('ي', 'ی').Replace('ك', 'ک');
        if (term.Length > 160) return Results.BadRequest();
        var allowed = Enum.GetValues<WorldEntityType>();
        if (!string.IsNullOrWhiteSpace(types))
        {
            var requested = types.Split(',', StringSplitOptions.TrimEntries);
            if (requested.Length > 9 || requested.Any(name => !Enum.TryParse<WorldEntityType>(name, true, out var parsed) || !Enum.IsDefined(parsed)))
                return Results.BadRequest();
            allowed = requested.Select(name => Enum.Parse<WorldEntityType>(name, true)).Distinct().ToArray();
        }
        var results = new List<ConnectedLore.Entry>();
        foreach (var type in allowed)
            results.AddRange(await ConnectedLore.Catalog(db, worldId, type, null, term, ct));
        return Results.Ok(results.OrderBy(x => x.Name).ThenBy(x => x.Type).ThenBy(x => x.Id).Take(24));
    }

    private static async Task<IResult> List(Guid worldId, WorldEntityType type, Guid id, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct)
    {
        var key = new EntityKey(type, id);
        if (!await Exists(db, worldId, user.UserId(), key, ct)) return Results.NotFound();
        return Results.Ok((await ConnectedLore.ReadLinks(db, worldId, key, ct)).Relations);
    }

    private static Task<IResult> Write(Guid worldId, WorldEntityType type, Guid id, Guid? relationId, RelationWrite input,
        ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        var key = new EntityKey(type, id);
        if (!await Exists(db, worldId, user.UserId(), key, ct)) return Results.NotFound();
        var other = new EntityKey(input.TargetType, input.TargetId);
        var label = input.Label?.Trim();
        var relationType = input.RelationType?.Trim();
        var style = input.StylePreset?.Trim();
        var color = input.Color?.Trim();
        if (key == other || !Enum.IsDefined(other.Type) || other.Id == Guid.Empty ||
            label is not { Length: > 0 and <= 160 } || relationType is not { Length: > 0 and <= 40 } ||
            input.Notes is { Length: > 2000 } || !LoreBoardEndpoints.ValidStylePreset(style) ||
            color is { Length: > 32 } ||
            (input.StartSortOrder is { } start && input.EndSortOrder is { } end && start > end) ||
            (await ConnectedLore.Resolve(db, worldId, [other], ct)).Count == 0)
            return Results.BadRequest(new { message = "نوع، عنوان یا مقصد رابطه نامعتبر است." });

        var relation = relationId is { } existing
            ? await ConnectedLore.Relations(db, worldId, key).SingleOrDefaultAsync(x => x.Id == existing, ct)
            : new EntityRelation { Id = Guid.NewGuid(), WorldId = worldId, SourceType = type, SourceId = id };
        if (relation is null) return Results.NotFound();
        if (relation.SourceType == type && relation.SourceId == id)
        {
            relation.TargetType = other.Type;
            relation.TargetId = other.Id;
        }
        else
        {
            relation.SourceType = other.Type;
            relation.SourceId = other.Id;
        }
        relation.Label = label;
        relation.RelationType = relationType;
        relation.IsBidirectional = input.IsBidirectional;
        if (input.ReverseDirection)
        {
            (relation.SourceType, relation.TargetType) = (relation.TargetType, relation.SourceType);
            (relation.SourceId, relation.TargetId) = (relation.TargetId, relation.SourceId);
        }
        relation.Notes = input.Notes?.Trim() ?? "";
        relation.StylePreset = string.IsNullOrWhiteSpace(style) ? null : style;
        relation.Color = string.IsNullOrWhiteSpace(color) ? null : color;
        relation.StartSortOrder = input.StartSortOrder;
        relation.EndSortOrder = input.EndSortOrder;
        if (relationId is null) db.EntityRelations.Add(relation);
        await db.SaveChangesAsync(ct);
        return relationId.HasValue ? Results.NoContent()
            : Results.Created($"/api/worlds/{worldId}/entities/{(int)type}/{id}/relations/{relation.Id}", new { relation.Id });
    }, ct);

    private static Task<IResult> Deactivate(Guid worldId, WorldEntityType type, Guid id, Guid relationId, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        var key = new EntityKey(type, id);
        if (!await Exists(db, worldId, user.UserId(), key, ct)) return Results.NotFound();
        var updated = await ConnectedLore.Relations(db, worldId, key).Where(r => r.Id == relationId)
            .ExecuteUpdateAsync(setters => setters.SetProperty(r => r.IsActive, false), ct);
        return updated == 0 ? Results.NotFound() : Results.NoContent();
    }, ct);

    private static async Task<bool> Exists(AfsanDbContext db, Guid world, Guid user, EntityKey key, CancellationToken ct) =>
        Enum.IsDefined(key.Type) && await OwnsWorld(db, user, world, ct) &&
        (await ConnectedLore.Resolve(db, world, [key], ct)).Count == 1;

    private static async Task<ILoreContent?> FindProfile(AfsanDbContext db, Guid world, Guid user, WorldEntityType type,
        Guid id, CancellationToken ct)
    {
        if (!await OwnsWorld(db, user, world, ct)) return null;
        return type switch
        {
            WorldEntityType.Place => await db.Places.SingleOrDefaultAsync(x => x.WorldId == world && x.Id == id, ct),
            WorldEntityType.Character => await db.Characters.SingleOrDefaultAsync(x => x.WorldId == world && x.Id == id, ct),
            WorldEntityType.Group => await db.Factions.SingleOrDefaultAsync(x => x.WorldId == world && x.Id == id, ct),
            WorldEntityType.CustomEntity => await db.CustomEntities.SingleOrDefaultAsync(x =>
                x.WorldId == world && x.Id == id && x.IsActive, ct),
            _ => null
        };
    }

    private static async Task<IResult> UpdateSummary(Guid worldId, WorldEntityType type, Guid id, SummaryWrite input,
        HttpContext context, AfsanDbContext db, CancellationToken ct)
    {
        var entry = await FindProfile(db, worldId, context.User.UserId(), type, id, ct);
        if (entry is null) return Results.NotFound();
        if (context.Request.Headers.IfMatch.ToString() != Version(entry.Version)) return Stale();
        var summary = input.Summary?.Trim();
        if (summary is null || summary.Length > 500)
            return Results.BadRequest(new { message = "خلاصه باید حداکثر ۵۰۰ نویسه باشد." });
        entry.Summary = summary.Length == 0 ? null : summary;
        if (!await TrySave(db, ct)) return Stale();
        return Results.Ok(new { entry.Summary, version = Version(entry.Version) });
    }

    private static async Task<IResult> GetAvatar(Guid worldId, WorldEntityType type, Guid id, HttpContext context,
        AfsanDbContext db, IllustrationFiles files, CancellationToken ct)
    {
        var uid = context.User.UserId();
        var ownedWorld = OwnedWorlds(db, uid).Where(world => world.Id == worldId);
        var avatars = type switch
        {
            WorldEntityType.Place => db.Places.Where(place => place.Id == id && ownedWorld.Any(world => world.Id == place.WorldId))
                .Select(place => place.AvatarUrl),
            WorldEntityType.Character => db.Characters.Where(character => character.Id == id && ownedWorld.Any(world => world.Id == character.WorldId))
                .Select(character => character.AvatarUrl),
            WorldEntityType.Group => db.Factions.Where(group => group.Id == id && ownedWorld.Any(world => world.Id == group.WorldId))
                .Select(group => group.AvatarUrl),
            WorldEntityType.CustomEntity => db.CustomEntities.Where(entity =>
                    entity.Id == id && entity.IsActive && ownedWorld.Any(world => world.Id == entity.WorldId))
                .Select(entity => entity.AvatarUrl),
            _ => null
        };
        if (avatars is null) return Results.NotFound();
        var file = AvatarFile(await avatars.SingleOrDefaultAsync(ct));
        if (file is null || !File.Exists(files.PathFor(uid, file))) return Results.NotFound();
        context.Response.Headers.CacheControl = "private, no-store";
        context.Response.Headers.XContentTypeOptions = "nosniff";
        return Results.File(files.PathFor(uid, file), file.EndsWith(".png", StringComparison.Ordinal) ? "image/png" : "image/jpeg");
    }

    private static async Task<IResult> UploadAvatar(Guid worldId, WorldEntityType type, Guid id, HttpContext context,
        AfsanDbContext db, IllustrationFiles files, CancellationToken ct)
    {
        var uid = context.User.UserId();
        var entry = await FindProfile(db, worldId, uid, type, id, ct);
        if (entry is null) return Results.NotFound();
        if (context.Request.Headers.IfMatch.ToString() != Version(entry.Version)) return Stale();
        if (!context.Request.HasFormContentType) return Results.BadRequest();
        var form = await context.Request.ReadFormAsync(ct);
        var upload = form.Files.GetFile("image");
        if (upload is null || upload.Length is < 32 or > 2_000_000) return InvalidImage();
        var bytes = new byte[(int)upload.Length];
        await using (var stream = upload.OpenReadStream()) await stream.ReadExactlyAsync(bytes, ct);
        if (!IllustrationImages.TryDescribe(bytes, out var mime, out var width, out var height) ||
            width is < 1 or > 2048 || height is < 1 or > 2048) return InvalidImage();

        var old = AvatarFile(entry.AvatarUrl);
        var file = await files.SaveAsync(uid, Guid.NewGuid(), bytes, mime == "image/png" ? ".png" : ".jpg", ct);
        entry.AvatarUrl = $"/api/worlds/{worldId}/entities/{(int)type}/{id}/avatar?v={file}";
        if (entry is Character)
            db.CharacterAvatars.Add(new CharacterAvatar
            {
                Id = Guid.NewGuid(), WorldId = worldId, CharacterId = id, StoredFile = file, Label = "آپلود",
                Source = "uploaded", CreatedAt = DateTimeOffset.UtcNow
            });
        if (!await TrySave(db, ct))
        {
            files.TryDelete(uid, file);
            return Stale();
        }
        // Lookbook portraits keep their files so the author can switch back to them.
        if (old is not null && !await db.CharacterAvatars.AnyAsync(a => a.StoredFile == old, ct))
            files.TryDelete(uid, old);
        return Results.Ok(new { entry.AvatarUrl, version = Version(entry.Version) });
    }

    internal static string? AvatarFile(string? url)
    {
        if (url is null) return null;
        var suffix = url.LastIndexOf("?v=", StringComparison.Ordinal);
        return suffix >= 0 ? url[(suffix + 3)..] : null;
    }

    private static IResult InvalidImage() =>
        Results.BadRequest(new { message = "تصویر باید PNG یا JPG، تا ۲ مگابایت و حداکثر ۲۰۴۸ در ۲۰۴۸ پیکسل باشد." });
}
