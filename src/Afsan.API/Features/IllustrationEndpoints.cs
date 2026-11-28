using System.Text.Json;
using Afsan.Domain.Entities;
using Afsan.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Afsan.API.Features;

public static class IllustrationEndpoints
{
    public static void MapIllustrations(this WebApplication app)
    {
        app.MapGet("/api/illustrations/status", (IOptions<AiOptions> options) =>
        {
            var settings = options.Value;
            return Results.Ok(new
            {
                dailyLimit = settings.EffectiveDailyLimit,
                providers = new[]
                {
                    new { id = IllustrationKinds.OpenAi, nameFa = "OpenAI", ready = settings.OpenAiReady },
                    new { id = IllustrationKinds.Gemini, nameFa = "Gemini", ready = settings.GeminiReady },
                    new { id = IllustrationKinds.Grok, nameFa = "Grok", ready = settings.GrokReady }
                }
            });
        });
        var api = app.MapGroup("/api").RequireAuthorization();
        api.MapGet("/illustrations/options", async (HttpContext context, AfsanDbContext db, IOptions<AiOptions> options, CancellationToken ct) =>
        {
            var settings = options.Value;
            var since = DateTimeOffset.UtcNow.AddDays(-1);
            var used = await db.MapIllustrations.CountAsync(item => item.UserId == context.User.UserId() && item.CreatedAt >= since, ct);
            return Results.Ok(new
            {
                dailyLimit = settings.EffectiveDailyLimit,
                usedToday = used,
                providers = new[]
                {
                    new { id = IllustrationKinds.OpenAi, nameFa = "OpenAI", ready = settings.OpenAiReady },
                    new { id = IllustrationKinds.Gemini, nameFa = "Gemini", ready = settings.GeminiReady },
                    new { id = IllustrationKinds.Grok, nameFa = "Grok", ready = settings.GrokReady }
                }
            });
        });
        api.MapGet("/maps/{id:guid}/illustrations", async (Guid id, HttpContext context, AfsanDbContext db, CancellationToken ct) =>
        {
            var userId = context.User.UserId();
            if (!await db.Maps.AnyAsync(map => map.Id == id && map.UserId == userId && !map.IsTemplate, ct)) return Results.NotFound();
            var items = await db.MapIllustrations.AsNoTracking().Where(item => item.MapId == id && item.UserId == userId)
                .OrderByDescending(item => item.CreatedAt).Take(24)
                .Select(item => new { item.Id, item.Provider, item.Style, item.Width, item.Height, item.CreatedAt, item.ContentType })
                .ToListAsync(ct);
            return Results.Ok(items);
        });
        api.MapGet("/illustrations/{id:guid}/file", async (Guid id, HttpContext context, AfsanDbContext db, IllustrationFiles files, CancellationToken ct) =>
        {
            var item = await Owned(id, context.User.UserId(), db, ct);
            if (item is null) return Results.NotFound();
            var path = files.PathFor(item.UserId, item.StoredFile);
            return File.Exists(path) ? Results.File(path, item.ContentType) : Results.NotFound();
        });
        api.MapDelete("/illustrations/{id:guid}", async (Guid id, HttpContext context, AfsanDbContext db, IllustrationFiles files, CancellationToken ct) =>
        {
            var userId = context.User.UserId();
            var item = await db.MapIllustrations.SingleOrDefaultAsync(picture => picture.Id == id && picture.UserId == userId, ct);
            if (item is null) return Results.NotFound();
            var stored = item.StoredFile;
            db.MapIllustrations.Remove(item);
            await db.SaveChangesAsync(ct);
            files.TryDelete(userId, stored);
            return Results.NoContent();
        });
        api.MapPost("/maps/{id:guid}/illustrations", Create).RequireRateLimiting("illustrate");
    }

    private static async Task<IResult> Create(Guid id, HttpRequest request, HttpContext context, AfsanDbContext db, MapIllustrator illustrator, IllustrationFiles files, IOptions<AiOptions> options, CancellationToken ct)
    {
        if (!request.HasFormContentType) return Results.BadRequest(new { message = "درخواست نگاره نامعتبر است." });
        var form = await request.ReadFormAsync(ct);
        var provider = form["provider"].ToString();
        var style = form["style"].ToString();
        var settings = options.Value;
        if (!IllustrationKinds.Provider(provider) || !IllustrationKinds.Style(style)) return Results.BadRequest(new { message = "سبک یا سرویس نگاره نامعتبر است." });
        if (!settings.Ready(provider))
            return Results.Json(new { message = "این سرویس تصویر روی سرور فعال نشده است." }, statusCode: 503);

        var userId = context.User.UserId();
        var map = await db.Maps.AsNoTracking().SingleOrDefaultAsync(item => item.Id == id && item.UserId == userId && !item.IsTemplate, ct);
        if (map is null) return Results.NotFound();
        var since = DateTimeOffset.UtcNow.AddDays(-1);
        if (await db.MapIllustrations.CountAsync(item => item.UserId == userId && item.CreatedAt >= since, ct) >= settings.EffectiveDailyLimit)
            return Results.Json(new { message = "سقف نگاره‌های ۲۴ ساعت اخیر پر شده است." }, statusCode: 429);

        var upload = form.Files.GetFile("image");
        if (upload is null || upload.Length < 32) return Results.BadRequest(new { message = "تصویر نقشه خالی است." });
        if (upload.Length > IllustrationImages.MaxReferenceBytes) return Results.BadRequest(new { message = "تصویر نقشه برای نگاره بزرگ است." });
        var reference = new byte[(int)upload.Length];
        await using (var stream = upload.OpenReadStream())
        {
            var read = 0;
            while (read < reference.Length)
            {
                var count = await stream.ReadAsync(reference.AsMemory(read), ct);
                if (count == 0) break;
                read += count;
            }
            if (read != reference.Length) return Results.BadRequest(new { message = "تصویر نقشه ناقص رسید." });
        }
        if (!IllustrationImages.TryDescribe(reference, out var referenceType, out _, out _))
            return Results.BadRequest(new { message = "فقط تصویر PNG یا JPG پذیرفته می‌شود." });

        string prompt;
        try { prompt = IllustrationPrompt.Build(style, map.MapJson); }
        catch (JsonException) { return Results.BadRequest(new { message = "ساختار نقشه برای نگاره خوانا نیست." }); }

        string? orphan = null;
        try
        {
            var made = await illustrator.CreateAsync(provider, prompt, reference, referenceType, map.Width, map.Height, ct);
            var illustrationId = Guid.NewGuid();
            orphan = await files.SaveAsync(userId, illustrationId, made.Bytes, made.ContentType == "image/jpeg" ? ".jpg" : ".png", ct);
            var row = new MapIllustration
            {
                Id = illustrationId, UserId = userId, MapId = id, Provider = provider, Style = style,
                Prompt = prompt.Length > 8000 ? prompt[..8000] : prompt, StoredFile = orphan, ContentType = made.ContentType,
                Width = made.Width, Height = made.Height, CreatedAt = DateTimeOffset.UtcNow
            };
            db.MapIllustrations.Add(row);
            await db.SaveChangesAsync(ct);
            orphan = null;
            return Results.Ok(new
            {
                row.Id, row.Provider, row.Style, row.Width, row.Height, row.CreatedAt, row.ContentType,
                imageBase64 = Convert.ToBase64String(made.Bytes)
            });
        }
        catch (IllustrationException ex)
        {
            var billing = ex.Message.Contains("اعتبار", StringComparison.Ordinal)
                || ex.Message.Contains("صورتحساب", StringComparison.Ordinal)
                || ex.Message.Contains("سهمیه", StringComparison.Ordinal);
            var status = billing || ex.Message.Contains("سقف", StringComparison.Ordinal) ? 429 : 502;
            return Results.Json(new { message = ex.Message }, statusCode: status);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or IOException)
        {
            return Results.Json(new { message = "اتصال به سرویس تصویر برقرار نشد. کمی بعد دوباره تلاش کنید." }, statusCode: 502);
        }
        finally { if (orphan is not null) files.TryDelete(userId, orphan); }
    }

    private static Task<MapIllustration?> Owned(Guid id, Guid userId, AfsanDbContext db, CancellationToken ct) =>
        db.MapIllustrations.AsNoTracking().SingleOrDefaultAsync(item => item.Id == id && item.UserId == userId, ct);
}
