using System.Security.Claims;
using Afsan.Application.Lore;
using Afsan.Domain.Entities;
using Afsan.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using static Afsan.API.Features.AiLoreEndpoints;
using static Afsan.API.Features.WorldEndpoints;

namespace Afsan.API.Features;

/// <summary>AI Avatar Studio: prompt co-pilot, portrait generation and the per-character lookbook.</summary>
public static class CharacterAvatarEndpoints
{
    public sealed record Chips(string? AgeBuild, string? FaceHair, string? Clothing, string? MoodLighting, string? Background);
    public sealed record DraftWrite(string? ProviderId, string? RefinementInstruction, Chips? CurrentChips);
    public sealed record GenerateWrite(string? ProviderId, string? Prompt, string? Style, string? Label);
    public sealed record ActivateWrite(string? Version);
    public sealed record LabelWrite(string? Label);

    private sealed record DraftReply(string? Prompt, Chips? Chips);

    private static readonly Dictionary<string, string> StyleDescriptions = new()
    {
        ["hand_painted_fantasy"] = "hand-painted fantasy illustration, visible brush strokes, rich warm palette",
        ["cel_shaded_anime"] = "2D cel-shaded anime illustration, clean line art, flat shading",
        ["dark_fantasy"] = "dark gothic ink illustration, heavy contrast, moody shadows, fine cross-hatching",
        ["cinematic_concept"] = "cinematic concept art, dramatic lighting, painterly realism",
        ["ink_watercolor"] = "storybook watercolor and ink illustration, soft washes, gentle edges"
    };

    public static void MapCharacterAvatars(this WebApplication app)
    {
        var group = app.MapGroup("/api/worlds/{worldId:guid}/characters/{id:guid}/avatar").RequireAuthorization();
        group.AddEndpointFilter(async (ctx, next) =>
        {
            try { return await next(ctx); }
            catch (AiCompletionException ex) { return Results.Json(new { ex.Message }, statusCode: ex.StatusCode); }
            catch (IllustrationException ex)
            {
                var billing = ex.Message.Contains("اعتبار", StringComparison.Ordinal)
                    || ex.Message.Contains("صورتحساب", StringComparison.Ordinal)
                    || ex.Message.Contains("سهمیه", StringComparison.Ordinal)
                    || ex.Message.Contains("سقف", StringComparison.Ordinal);
                return Results.Json(new { message = ex.Message }, statusCode: billing ? 429 : 502);
            }
            catch (HttpRequestException)
            {
                return Results.Json(new { message = "اتصال به سرویس تصویر برقرار نشد. کمی بعد دوباره تلاش کنید." }, statusCode: 502);
            }
        });
        group.MapPost("/draft-prompt", DraftPrompt).RequireRateLimiting("lore-ai");
        group.MapPost("/generate", Generate).RequireRateLimiting("lore-ai");
        group.MapGet("/history", History);
        group.MapPost("/history", UploadCropped);
        group.MapGet("/history/{avatarId:guid}/file", GetFile);
        group.MapPost("/history/{avatarId:guid}/activate", Activate);
        group.MapPatch("/history/{avatarId:guid}", Relabel);
        group.MapDelete("/history/{avatarId:guid}", Remove);
    }

    private static async Task<IResult> DraftPrompt(Guid worldId, Guid id, DraftWrite? input, ClaimsPrincipal user,
        AfsanDbContext db, IWorldContextBuilder context, IAiCompletionRouter ai, CancellationToken ct)
    {
        var uid = user.UserId();
        var character = await db.Characters.AsNoTracking().Include(c => c.HomePlace)
            .SingleOrDefaultAsync(c => c.Id == id && c.WorldId == worldId &&
                OwnedWorlds(db, uid).Any(w => w.Id == c.WorldId), ct);
        if (character is null) return Results.NotFound();
        var instruction = Clean(input?.RefinementInstruction);
        if (instruction is { Length: > 300 }) return Invalid("دستور اصلاح حداکثر ۳۰۰ نویسه است.");
        if (input?.CurrentChips is { } given && ChipsInvalid(given)) return Invalid("هر ویژگی بصری حداکثر ۲۰۰ نویسه است.");
        var artStyle = await OwnedWorlds(db, uid).Where(w => w.Id == worldId).Select(w => w.DefaultArtStyle).SingleAsync(ct);

        var canon = await context.BuildAsync(worldId, character.Name, null, ct);
        var lore = string.Join("\n", new[]
        {
            "Name: " + character.Name,
            Line("Role/subtitle", character.Subtitle),
            Line("Summary", character.Summary),
            Line("Home place", character.HomePlace?.Name),
            Line("Status", character.Status),
            Line("Attributes (JSON)", Shorten(character.AttributesJson, 1500)),
            Line("Preferred art style", artStyle is not null && StyleDescriptions.TryGetValue(artStyle, out var d) ? d : null),
            input?.CurrentChips is { } currentChips ? "Current visual chips (keep unless the instruction changes them): " +
                System.Text.Json.JsonSerializer.Serialize(currentChips, Json) : null,
            instruction is null ? null : "Author's refinement instruction (Persian): " + instruction,
            "World tone and canon:\n" + Shorten(canon.Text, 3000)
        }.Where(x => x is not null));

        var reply = await Structured<DraftReply>(ai, input?.ProviderId, CanonInstructions + """

            You write character-portrait prompts for an image model.
            Using the character data below, decide the visual details and return ONLY JSON:
            {"prompt":"...","chips":{"ageBuild":"...","faceHair":"...","clothing":"...","moodLighting":"...","background":"..."}}
            - "prompt": English, 40-120 words, a head-and-shoulders portrait, 1:1 framing, face clearly visible.
              It must incorporate every chip. No text, letters, watermarks or UI. Do not mention art style names.
            - Each chip: a short Persian phrase (max 12 words) describing that aspect.
            - If a refinement instruction is present, apply it and keep unrelated chips unchanged.
            """, [], lore, ct);

        if (reply.Prompt?.Trim() is not { Length: > 20 and <= 2000 } prompt || reply.Chips is not { } chips || ChipsInvalid(chips))
            throw InvalidProvider();
        return Results.Ok(new
        {
            prompt,
            chips = new
            {
                ageBuild = chips.AgeBuild?.Trim() ?? "", faceHair = chips.FaceHair?.Trim() ?? "",
                clothing = chips.Clothing?.Trim() ?? "", moodLighting = chips.MoodLighting?.Trim() ?? "",
                background = chips.Background?.Trim() ?? ""
            },
            defaultArtStyle = artStyle
        });
    }

    private static async Task<IResult> Generate(Guid worldId, Guid id, GenerateWrite input, ClaimsPrincipal user,
        AfsanDbContext db, IOptions<AiOptions> options, SceneIllustrator illustrator, IllustrationFiles files,
        CancellationToken ct)
    {
        var uid = user.UserId();
        if (!await OwnedCharacters(db, uid, worldId).AnyAsync(c => c.Id == id, ct)) return Results.NotFound();
        if (Clean(input.Prompt) is not { Length: > 10 and <= 2000 } prompt)
            return Invalid("پرامپت تصویر باید بین ۱۱ تا ۲۰۰۰ نویسه باشد.");
        if (input.Style is not { } style || !ChapterImageEndpoints.ArtStyles.Contains(style) ||
            !StyleDescriptions.TryGetValue(style, out var styleText))
            return Invalid("سبک تصویر نامعتبر است.");
        var label = Clean(input.Label);
        if (label is { Length: > 80 }) return Invalid("برچسب حداکثر ۸۰ نویسه است.");
        var provider = string.IsNullOrWhiteSpace(input.ProviderId)
            ? ChapterImageEndpoints.FirstReady(options.Value)
            : input.ProviderId.Trim().ToLowerInvariant();
        if (provider is null || !IllustrationKinds.Provider(provider) || !options.Value.Ready(provider))
            return Results.Json(new { message = "ارائه‌دهندهٔ تصویر آماده نیست." }, statusCode: 503);

        var since = DateTimeOffset.UtcNow.AddDays(-1);
        var generatedToday = await db.CharacterAvatars.CountAsync(a => a.Source == "generated" && a.CreatedAt >= since &&
            OwnedWorlds(db, uid).Any(w => w.Id == a.WorldId), ct);
        if (generatedToday >= options.Value.EffectiveDailyLimit)
            return Results.Json(new { message = "سقف تصویرهای ۲۴ ساعت اخیر پر شده است." }, statusCode: 429);

        var fullPrompt = $"{prompt}\nArt style: {styleText}. Square 1:1 head-and-shoulders portrait, no text or watermark.";
        string? orphan = null;
        try
        {
            var made = await illustrator.GenerateAsync(provider, fullPrompt, "1:1", ct);
            var avatarId = Guid.NewGuid();
            var ext = made.ContentType.Contains("jpeg", StringComparison.OrdinalIgnoreCase) ? ".jpg" : ".png";
            orphan = await files.SaveAsync(uid, avatarId, made.Bytes, ext, ct);
            var row = new CharacterAvatar
            {
                Id = avatarId, WorldId = worldId, CharacterId = id, StoredFile = orphan, Prompt = prompt,
                Style = style, Label = label, Source = "generated", CreatedAt = DateTimeOffset.UtcNow
            };
            db.CharacterAvatars.Add(row);
            await db.SaveChangesAsync(ct);
            orphan = null;
            return Results.Ok(new { avatar = Dto(row, worldId, null) });
        }
        finally { if (orphan is not null) files.TryDelete(uid, orphan); }
    }

    private static async Task<IResult> History(Guid worldId, Guid id, ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct)
    {
        var character = await OwnedCharacters(db, user.UserId(), worldId).AsNoTracking()
            .Select(c => new { c.Id, c.AvatarUrl }).SingleOrDefaultAsync(c => c.Id == id, ct);
        if (character is null) return Results.NotFound();
        var active = ConnectedLoreEndpoints.AvatarFile(character.AvatarUrl);
        var rows = await db.CharacterAvatars.AsNoTracking().Where(a => a.CharacterId == id && a.WorldId == worldId)
            .OrderByDescending(a => a.CreatedAt).ThenBy(a => a.Id).ToListAsync(ct);
        return Results.Ok(rows.Select(r => Dto(r, worldId, active)));
    }

    private static async Task<IResult> UploadCropped(Guid worldId, Guid id, HttpContext context, AfsanDbContext db,
        IllustrationFiles files, CancellationToken ct)
    {
        var uid = context.User.UserId();
        if (!await OwnedCharacters(db, uid, worldId).AnyAsync(c => c.Id == id, ct)) return Results.NotFound();
        if (!context.Request.HasFormContentType) return Results.BadRequest();
        var form = await context.Request.ReadFormAsync(ct);
        var upload = form.Files.GetFile("image");
        if (upload is null || upload.Length is < 32 or > 2_000_000) return InvalidImage();
        var bytes = new byte[(int)upload.Length];
        await using (var stream = upload.OpenReadStream()) await stream.ReadExactlyAsync(bytes, ct);
        if (!IllustrationImages.TryDescribe(bytes, out var mime, out var width, out var height) ||
            width is < 1 or > 2048 || height is < 1 or > 2048) return InvalidImage();
        var label = Clean(form["label"].ToString());
        if (label is { Length: > 80 }) return Invalid("برچسب حداکثر ۸۰ نویسه است.");
        var style = Clean(form["style"].ToString());
        if (style is not null && !ChapterImageEndpoints.ArtStyles.Contains(style)) style = null;

        var avatarId = Guid.NewGuid();
        var file = await files.SaveAsync(uid, avatarId, bytes, mime == "image/png" ? ".png" : ".jpg", ct);
        var row = new CharacterAvatar
        {
            Id = avatarId, WorldId = worldId, CharacterId = id, StoredFile = file, Style = style, Label = label,
            Source = "cropped", CreatedAt = DateTimeOffset.UtcNow
        };
        try
        {
            db.CharacterAvatars.Add(row);
            await db.SaveChangesAsync(ct);
        }
        catch
        {
            files.TryDelete(uid, file);
            throw;
        }
        return Results.Ok(new { avatar = Dto(row, worldId, null) });
    }

    private static async Task<IResult> GetFile(Guid worldId, Guid id, Guid avatarId, ClaimsPrincipal user,
        AfsanDbContext db, IllustrationFiles files, CancellationToken ct)
    {
        var uid = user.UserId();
        if (!await OwnedCharacters(db, uid, worldId).AnyAsync(c => c.Id == id, ct)) return Results.NotFound();
        var stored = await db.CharacterAvatars.AsNoTracking()
            .Where(a => a.Id == avatarId && a.CharacterId == id && a.WorldId == worldId)
            .Select(a => a.StoredFile).SingleOrDefaultAsync(ct);
        if (stored is null) return Results.NotFound();
        try
        {
            var path = files.PathFor(uid, stored);
            if (!System.IO.File.Exists(path)) return Results.NotFound();
            return Results.File(path, stored.EndsWith(".jpg", StringComparison.Ordinal) ? "image/jpeg" : "image/png");
        }
        catch (InvalidOperationException) { return Results.NotFound(); }
    }

    private static async Task<IResult> Activate(Guid worldId, Guid id, Guid avatarId, ActivateWrite input, ClaimsPrincipal user,
        AfsanDbContext db, IllustrationFiles files, CancellationToken ct)
    {
        var uid = user.UserId();
        string? obsolete = null;
        var result = await InTransaction(db, async () =>
        {
            var character = await OwnedCharacters(db, uid, worldId).SingleOrDefaultAsync(c => c.Id == id, ct);
            if (character is null) return Results.NotFound();
            var row = await db.CharacterAvatars.AsNoTracking()
                .SingleOrDefaultAsync(a => a.Id == avatarId && a.CharacterId == id && a.WorldId == worldId, ct);
            if (row is null) return Results.NotFound();
            if (input.Version != Version(character.Version)) return Stale();
            var previous = ConnectedLoreEndpoints.AvatarFile(character.AvatarUrl);
            character.AvatarUrl = $"/api/worlds/{worldId}/entities/2/{id}/avatar?v={row.StoredFile}";
            character.UpdatedAt = DateTimeOffset.UtcNow;
            db.Entry(character).Property(c => c.UpdatedAt).IsModified = true;
            if (previous is not null && previous != row.StoredFile &&
                !await db.CharacterAvatars.AnyAsync(a => a.StoredFile == previous, ct))
                obsolete = previous; // legacy upload that never entered the lookbook
            if (!await TrySave(db, ct)) return Stale();
            return Results.Ok(new { avatarUrl = character.AvatarUrl, version = Version(character.Version) });
        }, ct);
        if (obsolete is not null && result is IStatusCodeHttpResult { StatusCode: >= 200 and < 300 })
            files.TryDelete(uid, obsolete);
        return result;
    }

    private static async Task<IResult> Relabel(Guid worldId, Guid id, Guid avatarId, LabelWrite input,
        ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct)
    {
        if (!await OwnedCharacters(db, user.UserId(), worldId).AnyAsync(c => c.Id == id, ct)) return Results.NotFound();
        var label = Clean(input.Label);
        if (label is { Length: > 80 }) return Invalid("برچسب حداکثر ۸۰ نویسه است.");
        var row = await db.CharacterAvatars.SingleOrDefaultAsync(a => a.Id == avatarId && a.CharacterId == id && a.WorldId == worldId, ct);
        if (row is null) return Results.NotFound();
        row.Label = label;
        await db.SaveChangesAsync(ct);
        return Results.Ok(new { avatar = Dto(row, worldId, null) });
    }

    private static async Task<IResult> Remove(Guid worldId, Guid id, Guid avatarId, ClaimsPrincipal user,
        AfsanDbContext db, IllustrationFiles files, CancellationToken ct)
    {
        var uid = user.UserId();
        var character = await OwnedCharacters(db, uid, worldId).AsNoTracking()
            .Select(c => new { c.Id, c.AvatarUrl }).SingleOrDefaultAsync(c => c.Id == id, ct);
        if (character is null) return Results.NotFound();
        var row = await db.CharacterAvatars.SingleOrDefaultAsync(a => a.Id == avatarId && a.CharacterId == id && a.WorldId == worldId, ct);
        if (row is null) return Results.NotFound();
        if (ConnectedLoreEndpoints.AvatarFile(character.AvatarUrl) == row.StoredFile)
            return Results.Conflict(new { message = "تصویر فعال شخصیت را نمی‌توان حذف کرد. ابتدا تصویر دیگری را فعال کنید." });
        db.CharacterAvatars.Remove(row);
        await db.SaveChangesAsync(ct);
        files.TryDelete(uid, row.StoredFile);
        return Results.NoContent();
    }

    private static object Dto(CharacterAvatar row, Guid worldId, string? activeFile) => new
    {
        row.Id, url = $"/api/worlds/{worldId}/characters/{row.CharacterId}/avatar/history/{row.Id}/file",
        row.Prompt, row.Style, row.Label, row.Source, row.CreatedAt, isActive = activeFile is not null && activeFile == row.StoredFile
    };

    private static bool ChipsInvalid(Chips c) =>
        new[] { c.AgeBuild, c.FaceHair, c.Clothing, c.MoodLighting, c.Background }.Any(x => x is { Length: > 200 });

    private static string? Line(string label, string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : label + ": " + value.Trim();

    private static string? Shorten(string? value, int length) =>
        value is null ? null : value.Length <= length ? value : value[..length];

    private static IQueryable<Character> OwnedCharacters(AfsanDbContext db, Guid uid, Guid worldId) =>
        db.Characters.Where(c => c.WorldId == worldId && OwnedWorlds(db, uid).Any(w => w.Id == c.WorldId));

    private static IResult InvalidImage() =>
        Results.BadRequest(new { message = "تصویر باید PNG یا JPG، تا ۲ مگابایت و حداکثر ۲۰۴۸ در ۲۰۴۸ پیکسل باشد." });
}
