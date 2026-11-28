using System.Security.Claims;
using Afsan.Application.Lore;
using Afsan.Domain.Entities;
using Afsan.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using static Afsan.API.Features.AiLoreEndpoints;
using static Afsan.API.Features.WorldEndpoints;
using WorldEntityType = Afsan.Domain.Entities.WorldEntityType;

namespace Afsan.API.Features;

public static class ChapterImageEndpoints
{
    public static readonly HashSet<string> ArtStyles =
    [
        "hand_painted_fantasy", "dark_fantasy", "ink_watercolor", "cel_shaded_anime", "cinematic_concept"
    ];

    public sealed record SuggestWrite(string? ProviderId);
    public sealed record CraftWrite(string? ProviderId, string? IdeaTitle, string? SceneDescription, string? ArtStyle, string? AspectRatio);
    public sealed record GenerateWrite(string? ProviderId, string? Prompt, string? ArtStyle, string? AspectRatio, bool SetAsCover);

    private sealed record IdeaDraft(string? Id, string? Title, string? SceneDescription, string? Mood, string? FocalSubject);
    private sealed record IdeasReply(IdeaDraft?[]? Ideas);
    private sealed record PromptReply(string? EnhancedPrompt);

    public static void MapChapterImages(this WebApplication app)
    {
        var world = app.MapGroup("/api/worlds/{worldId:guid}").RequireAuthorization();
        world.AddEndpointFilter(async (ctx, next) =>
        {
            try { return await next(ctx); }
            catch (AiCompletionException ex) { return Results.Json(new { ex.Message }, statusCode: ex.StatusCode); }
            catch (IllustrationException ex) { return Results.BadRequest(new { message = ex.Message }); }
        });
        var images = world.MapGroup("/chapters/{chapterId:guid}/images");
        images.MapGet("", ListImages);
        images.MapGet("/{imageId:guid}/file", GetFile);
        images.MapPost("/suggest-ideas", SuggestIdeas).RequireRateLimiting("lore-ai");
        images.MapPost("/craft-prompt", CraftPrompt).RequireRateLimiting("lore-ai");
        images.MapPost("/generate", GenerateImage).RequireRateLimiting("lore-ai");
        images.MapPut("/{imageId:guid}/set-cover", SetCover);
        images.MapDelete("/{imageId:guid}", DeleteImage);
    }

    private static async Task<IResult> ListImages(Guid worldId, Guid chapterId, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct)
    {
        if (!await Chapters(db, worldId, user.UserId()).AnyAsync(x => x.Id == chapterId, ct)) return Results.NotFound();
        var rows = await ActiveImages(db, worldId, chapterId).AsNoTracking()
            .OrderByDescending(x => x.IsCover).ThenByDescending(x => x.CreatedAtUtc).ThenBy(x => x.Id)
            .ToListAsync(ct);
        return Results.Ok(rows.Select(Dto));
    }

    private static async Task<IResult> SuggestIdeas(Guid worldId, Guid chapterId, SuggestWrite? input, ClaimsPrincipal user,
        AfsanDbContext db, IWorldContextBuilder context, IAiCompletionRouter ai, CancellationToken ct)
    {
        var owner = user.UserId();
        var chapter = await Chapters(db, worldId, owner).AsNoTracking().SingleOrDefaultAsync(x => x.Id == chapterId, ct);
        if (chapter is null) return Results.NotFound();
        var plain = ChapterSummarySupport.PlainText(chapter);
        if (string.IsNullOrWhiteSpace(plain))
            return Invalid("برای پیشنهاد ایده ابتدا متن فصل را ذخیره کنید.");

        var entities = await ConnectedLore.Resolve(db, worldId, new EntityKey?[]
        {
            chapter.PovCharacterId is { } pov ? new EntityKey(WorldEntityType.Character, pov) : null,
            chapter.PlaceId is { } place ? new EntityKey(WorldEntityType.Place, place) : null
        }.OfType<EntityKey>(), ct);
        var meta = string.Join("\n", new[]
        {
            "عنوان فصل: " + chapter.Title,
            chapter.PovCharacterId is { } povId && entities.TryGetValue(new(WorldEntityType.Character, povId), out var povEntity)
                ? "راوی: " + povEntity.Name : null,
            chapter.PlaceId is { } placeId && entities.TryGetValue(new(WorldEntityType.Place, placeId), out var placeEntity)
                ? "مکان: " + placeEntity.Name : null
        }.Where(x => x is not null));
        var source = string.Join("\n\n", Sections(plain).Take(2));
        var canon = await context.BuildAsync(worldId, chapter.Title + "\n" + source, chapter, ct);
        var reply = await Structured<IdeasReply>(ai, input?.ProviderId, CanonInstructions + """

            سه یا چهار ایدهٔ بصری متمایز برای تصویرسازی این فصل پیشنهاد بده. فارسی بنویس.
            هر ایده باید صحنهٔ قابل تصویرسازی داشته باشد، نه خلاصهٔ متنی.
            قالب:
            {"ideas":[{"id":"1","title":"عنوان کوتاه","sceneDescription":"شرح صحنه","mood":"حال‌وهوا","focalSubject":"سوژهٔ اصلی"}]}
            فرادادهٔ فصل:
            """ + "\n" + meta + "\nمرجع دفتر جهان:\n" + canon.Text, [], source, ct);
        if (reply.Ideas is not { Length: >= 3 and <= 4 }) throw InvalidProvider();
        var ideas = new List<object>();
        var index = 1;
        foreach (var idea in reply.Ideas)
        {
            if (idea?.Title?.Trim() is not { Length: > 0 and <= 120 } title ||
                idea.SceneDescription?.Trim() is not { Length: > 0 and <= 800 } scene ||
                idea.Mood?.Trim() is not { Length: > 0 and <= 80 } mood ||
                idea.FocalSubject?.Trim() is not { Length: > 0 and <= 160 } focal)
                throw InvalidProvider();
            ideas.Add(new
            {
                id = string.IsNullOrWhiteSpace(idea.Id) ? index.ToString() : idea.Id.Trim(),
                title, sceneDescription = scene, mood, focalSubject = focal
            });
            index++;
        }
        return Results.Ok(ideas);
    }

    private static async Task<IResult> CraftPrompt(Guid worldId, Guid chapterId, CraftWrite input, ClaimsPrincipal user,
        AfsanDbContext db, IAiCompletionRouter ai, CancellationToken ct)
    {
        if (!await Chapters(db, worldId, user.UserId()).AnyAsync(x => x.Id == chapterId, ct)) return Results.NotFound();
        if (Clean(input.SceneDescription) is not { Length: > 0 and <= 1200 } scene)
            return Invalid("شرح صحنه باید بین ۱ تا ۱۲۰۰ نویسه باشد.");
        var title = Clean(input.IdeaTitle) ?? "Chapter scene";
        if (title.Length > 160) return Invalid("عنوان ایده حداکثر ۱۶۰ نویسه است.");
        if (input.ArtStyle is not { } style || !ArtStyles.Contains(style))
            return Invalid("سبک تصویر نامعتبر است.");
        var aspect = input.AspectRatio is "16:9" or "3:4" or "1:1" ? input.AspectRatio : "16:9";
        var reply = await Structured<PromptReply>(ai, input.ProviderId, """
            You craft advanced English image-generation prompts for literary fantasy covers.
            Return ONLY valid JSON: {"enhancedPrompt":"..."}.
            The prompt must describe composition, lighting, atmosphere, color palette, camera/framing,
            and material textures. No text, letters, watermarks, logos, or UI in the image.
            Keep the prompt under 1200 characters.
            """, [],
            $"Title: {title}\nScene: {scene}\nArt style: {style}\nAspect ratio: {aspect}", ct);
        if (reply.EnhancedPrompt?.Trim() is not { Length: > 20 and <= 2000 } prompt)
            throw InvalidProvider();
        return Results.Ok(new { enhancedPrompt = prompt });
    }

    private static async Task<IResult> GenerateImage(Guid worldId, Guid chapterId, GenerateWrite input, ClaimsPrincipal user,
        AfsanDbContext db, IOptions<AiOptions> options, SceneIllustrator illustrator, IllustrationFiles files,
        CancellationToken ct)
    {
        var owner = user.UserId();
        if (!await Chapters(db, worldId, owner).AnyAsync(x => x.Id == chapterId, ct)) return Results.NotFound();
        if (Clean(input.Prompt) is not { Length: > 10 and <= 4000 } prompt)
            return Invalid("پرامپت تصویر باید بین ۱۱ تا ۴۰۰۰ نویسه باشد.");
        if (input.ArtStyle is not { } style || !ArtStyles.Contains(style))
            return Invalid("سبک تصویر نامعتبر است.");
        var aspect = input.AspectRatio is "16:9" or "3:4" or "1:1" ? input.AspectRatio : "16:9";
        var provider = string.IsNullOrWhiteSpace(input.ProviderId)
            ? FirstReady(options.Value)
            : input.ProviderId.Trim().ToLowerInvariant();
        if (provider is null || !IllustrationKinds.Provider(provider) || !options.Value.Ready(provider))
            return Results.Json(new { message = "ارائه‌دهندهٔ تصویر آماده نیست." }, statusCode: 503);

        var made = await illustrator.GenerateAsync(provider, prompt, aspect!, ct);
        var id = Guid.NewGuid();
        var extension = made.ContentType.Contains("jpeg", StringComparison.OrdinalIgnoreCase) ? ".jpg" : ".png";
        var stored = await files.SaveAsync(owner, id, made.Bytes, extension, ct);
        var url = $"/api/worlds/{worldId}/chapters/{chapterId}/images/{id}/file";
        var row = new ChapterImage
        {
            Id = id, ChapterId = chapterId, WorldId = worldId, ImageUrl = url, StoredFile = stored,
            PromptUsed = prompt, Style = style, AspectRatio = aspect!, IsCover = false,
            CreatedAtUtc = DateTime.UtcNow
        };
        if (input.SetAsCover)
        {
            var covers = await ActiveImages(db, worldId, chapterId).Where(x => x.IsCover).ToListAsync(ct);
            foreach (var cover in covers) cover.IsCover = false;
            row.IsCover = true;
        }
        db.ChapterImages.Add(row);
        await db.SaveChangesAsync(ct);
        return Results.Ok(Dto(row));
    }

    private static async Task<IResult> SetCover(Guid worldId, Guid chapterId, Guid imageId, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct)
    {
        var owner = user.UserId();
        if (!await Chapters(db, worldId, owner).AnyAsync(x => x.Id == chapterId, ct)) return Results.NotFound();
        var target = await ActiveImages(db, worldId, chapterId).SingleOrDefaultAsync(x => x.Id == imageId, ct);
        if (target is null) return Results.NotFound();
        var covers = await ActiveImages(db, worldId, chapterId).Where(x => x.IsCover && x.Id != imageId).ToListAsync(ct);
        foreach (var cover in covers) cover.IsCover = false;
        target.IsCover = true;
        await db.SaveChangesAsync(ct);
        return Results.Ok(Dto(target));
    }

    private static async Task<IResult> DeleteImage(Guid worldId, Guid chapterId, Guid imageId, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct)
    {
        if (!await Chapters(db, worldId, user.UserId()).AnyAsync(x => x.Id == chapterId, ct)) return Results.NotFound();
        var updated = await ActiveImages(db, worldId, chapterId).Where(x => x.Id == imageId)
            .ExecuteUpdateAsync(s => s.SetProperty(x => x.IsActive, false).SetProperty(x => x.IsCover, false), ct);
        return updated == 0 ? Results.NotFound() : Results.NoContent();
    }

    private static async Task<IResult> GetFile(Guid worldId, Guid chapterId, Guid imageId, ClaimsPrincipal user,
        AfsanDbContext db, IllustrationFiles files, CancellationToken ct)
    {
        var owner = user.UserId();
        if (!await Chapters(db, worldId, owner).AnyAsync(x => x.Id == chapterId, ct)) return Results.NotFound();
        var row = await ActiveImages(db, worldId, chapterId).AsNoTracking().SingleOrDefaultAsync(x => x.Id == imageId, ct);
        if (row is null) return Results.NotFound();
        try
        {
            var path = files.PathFor(owner, row.StoredFile);
            if (!File.Exists(path)) return Results.NotFound();
            var contentType = row.StoredFile.EndsWith(".jpg", StringComparison.OrdinalIgnoreCase) ? "image/jpeg" : "image/png";
            return Results.File(path, contentType, enableRangeProcessing: true);
        }
        catch (InvalidOperationException) { return Results.NotFound(); }
    }

    private static IQueryable<ChapterImage> ActiveImages(AfsanDbContext db, Guid worldId, Guid chapterId) =>
        db.ChapterImages.Where(x => x.WorldId == worldId && x.ChapterId == chapterId && x.IsActive);

    private static object Dto(ChapterImage row) => new
    {
        row.Id, row.ChapterId, row.WorldId, row.ImageUrl, row.PromptUsed, row.Style, row.AspectRatio,
        row.IsCover, row.CreatedAtUtc
    };

    internal static string? FirstReady(AiOptions options)
    {
        if (options.OpenAiReady) return IllustrationKinds.OpenAi;
        if (options.GeminiReady) return IllustrationKinds.Gemini;
        if (options.GrokReady) return IllustrationKinds.Grok;
        return null;
    }
}
