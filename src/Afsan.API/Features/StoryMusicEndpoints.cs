using System.Security.Claims;
using Afsan.Domain.Entities;
using Afsan.Infrastructure.Persistence;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.EntityFrameworkCore;
using static Afsan.API.Features.WorldEndpoints;

namespace Afsan.API.Features;

public static class StoryMusicEndpoints
{
    public sealed record PlaylistWrite(Guid[]? TrackIds);

    private const long MaxAudioBytes = 50L * 1024 * 1024;
    private static readonly Dictionary<string, string> AllowedMime = new(StringComparer.OrdinalIgnoreCase)
    {
        ["audio/mpeg"] = ".mp3",
        ["audio/mp3"] = ".mp3",
        ["audio/wav"] = ".wav",
        ["audio/x-wav"] = ".wav",
        ["audio/wave"] = ".wav",
        ["audio/ogg"] = ".ogg",
        ["audio/mp4"] = ".m4a",
        ["audio/x-m4a"] = ".m4a",
        ["audio/webm"] = ".webm",
    };

    private static readonly Dictionary<string, string> ExtensionMime = new(StringComparer.OrdinalIgnoreCase)
    {
        [".mp3"] = "audio/mpeg",
        [".wav"] = "audio/wav",
        [".ogg"] = "audio/ogg",
        [".m4a"] = "audio/mp4",
        [".webm"] = "audio/webm",
    };

    public static void MapStoryMusic(this WebApplication app)
    {
        var world = app.MapGroup("/api/worlds/{worldId:guid}").RequireAuthorization();
        world.MapGet("/music", ListWorldTracks);
        world.MapPost("/music", UploadTrack);
        world.MapGet("/music/{trackId:guid}/file", GetTrackFile);
        world.MapDelete("/music/{trackId:guid}", DeactivateTrack);

        var storyMusic = world.MapGroup("/stories/{storyId:guid}/music");
        storyMusic.MapGet("", ListStoryPlaylist);
        storyMusic.MapPut("", SetStoryPlaylist);
    }

    private static IQueryable<WorldMusicTrack> ActiveTracks(AfsanDbContext db, Guid worldId) =>
        db.WorldMusicTracks.Where(t => t.WorldId == worldId && t.IsActive);

    private static async Task<IResult> ListWorldTracks(Guid worldId, ClaimsPrincipal user, AfsanDbContext db,
        CancellationToken ct)
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        var tracks = await ActiveTracks(db, worldId).AsNoTracking()
            .OrderByDescending(t => t.CreatedAtUtc).ThenBy(t => t.Title)
            .Select(t => new
            {
                t.Id, t.Title, t.Artist, t.FileUrl, t.ContentType, t.DurationSeconds, t.FileSizeBytes,
                t.CreatedAtUtc, version = Version(t.Version)
            })
            .ToListAsync(ct);
        return Results.Ok(tracks);
    }

    private static async Task<IResult> UploadTrack(Guid worldId, HttpContext context, ClaimsPrincipal user,
        AfsanDbContext db, MusicFiles files, CancellationToken ct)
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        var sizeFeature = context.Features.Get<IHttpMaxRequestBodySizeFeature>();
        if (sizeFeature is { IsReadOnly: false }) sizeFeature.MaxRequestBodySize = MaxAudioBytes + 1024 * 1024;
        if (!context.Request.HasFormContentType) return Results.BadRequest(new { message = "فرمت بارگذاری نامعتبر است." });

        var form = await context.Request.ReadFormAsync(ct);
        var upload = form.Files.GetFile("audio");
        if (upload is null || upload.Length is < 32 or > MaxAudioBytes)
            return Results.BadRequest(new { message = "فایل صوتی باید کمتر از ۵۰ مگابایت باشد." });

        var contentType = (upload.ContentType ?? "").Trim();
        if (!AllowedMime.TryGetValue(contentType, out var extension))
        {
            extension = Path.GetExtension(upload.FileName ?? "").ToLowerInvariant();
            if (!ExtensionMime.TryGetValue(extension, out contentType))
                return Results.BadRequest(new { message = "نوع فایل صوتی پشتیبانی نمی‌شود." });
        }

        var title = (form["title"].ToString() ?? "").Trim();
        if (title.Length == 0)
            title = Path.GetFileNameWithoutExtension(upload.FileName ?? "") is { Length: > 0 and <= 200 } name
                ? name
                : "قطعه تازه";
        if (title.Length is < 1 or > 200)
            return Results.BadRequest(new { message = "عنوان قطعه نامعتبر است." });

        var artist = (form["artist"].ToString() ?? "").Trim();
        if (artist.Length > 200) return Results.BadRequest(new { message = "نام هنرمند نامعتبر است." });
        int? durationSeconds = null;
        if (int.TryParse(form["durationSeconds"], out var duration) && duration > 0)
            durationSeconds = duration;

        Guid? storyId = null;
        if (Guid.TryParse(form["storyId"], out var parsedStory) && parsedStory != Guid.Empty)
            storyId = parsedStory;

        var uid = user.UserId();
        var trackId = Guid.NewGuid();
        var bytes = new byte[(int)upload.Length];
        await using (var stream = upload.OpenReadStream())
            await stream.ReadExactlyAsync(bytes, ct);

        string stored;
        try
        {
            stored = await files.SaveAsync(uid, trackId, bytes, extension, ct);
        }
        catch (InvalidOperationException)
        {
            return Results.BadRequest(new { message = "ذخیرهٔ فایل صوتی ناموفق بود." });
        }

        var fileUrl = $"/api/worlds/{worldId}/music/{trackId}/file";
        var track = new WorldMusicTrack
        {
            Id = trackId,
            WorldId = worldId,
            Title = title,
            Artist = artist.Length == 0 ? null : artist,
            FileUrl = fileUrl,
            ContentType = contentType,
            StoredFile = stored,
            DurationSeconds = durationSeconds,
            FileSizeBytes = bytes.LongLength,
            CreatedAtUtc = DateTime.UtcNow,
            IsActive = true,
        };

        return await InTransaction(db, async () =>
        {
            if (storyId is { } sid)
            {
                var storyOk = await db.Stories.AnyAsync(s => s.Id == sid && s.WorldId == worldId && s.IsActive, ct);
                if (!storyOk)
                {
                    files.TryDelete(uid, stored);
                    return Results.NotFound();
                }
            }

            db.WorldMusicTracks.Add(track);
            if (storyId is { } linkStory)
            {
                var max = await db.StoryMusicTracks.Where(l => l.StoryId == linkStory)
                    .Select(l => (int?)l.OrderIndex).MaxAsync(ct) ?? -1;
                db.StoryMusicTracks.Add(new StoryMusicTrack
                {
                    StoryId = linkStory, TrackId = trackId, OrderIndex = max + 1
                });
            }

            if (!await TrySave(db, ct))
            {
                files.TryDelete(uid, stored);
                return Stale();
            }

            return Results.Ok(new
            {
                track.Id, track.Title, track.Artist, track.FileUrl, track.ContentType,
                track.DurationSeconds, track.FileSizeBytes, track.CreatedAtUtc,
                version = Version(track.Version)
            });
        }, ct);
    }

    private static async Task<IResult> GetTrackFile(Guid worldId, Guid trackId, HttpContext context,
        ClaimsPrincipal user, AfsanDbContext db, MusicFiles files, CancellationToken ct)
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        var track = await ActiveTracks(db, worldId).AsNoTracking()
            .SingleOrDefaultAsync(t => t.Id == trackId, ct);
        if (track is null) return Results.NotFound();
        try
        {
            var path = files.PathFor(user.UserId(), track.StoredFile);
            if (!File.Exists(path)) return Results.NotFound();
            context.Response.Headers.CacheControl = "private, no-store";
            context.Response.Headers.XContentTypeOptions = "nosniff";
            return Results.File(path, track.ContentType);
        }
        catch (InvalidOperationException)
        {
            return Results.NotFound();
        }
    }

    private static Task<IResult> DeactivateTrack(Guid worldId, Guid trackId, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        var track = await ActiveTracks(db, worldId).SingleOrDefaultAsync(t => t.Id == trackId, ct);
        if (track is null) return Results.NotFound();
        track.IsActive = false;
        var links = await db.StoryMusicTracks.Where(l => l.TrackId == trackId).ToListAsync(ct);
        db.StoryMusicTracks.RemoveRange(links);
        if (!await TrySave(db, ct)) return Stale();
        return Results.NoContent();
    }, ct);

    private static async Task<IResult> ListStoryPlaylist(Guid worldId, Guid storyId, ClaimsPrincipal user,
        AfsanDbContext db, CancellationToken ct)
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        if (!await db.Stories.AnyAsync(s => s.Id == storyId && s.WorldId == worldId && s.IsActive, ct))
            return Results.NotFound();

        var tracks = await (
            from link in db.StoryMusicTracks.AsNoTracking()
            join track in ActiveTracks(db, worldId).AsNoTracking() on link.TrackId equals track.Id
            where link.StoryId == storyId
            orderby link.OrderIndex, track.Title
            select new
            {
                track.Id, track.Title, track.Artist, track.FileUrl, track.ContentType,
                track.DurationSeconds, track.FileSizeBytes, track.CreatedAtUtc,
                orderIndex = link.OrderIndex, version = Version(track.Version)
            }).ToListAsync(ct);
        return Results.Ok(tracks);
    }

    private static Task<IResult> SetStoryPlaylist(Guid worldId, Guid storyId, PlaylistWrite input,
        ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct) => InTransaction(db, async () =>
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        if (!await db.Stories.AnyAsync(s => s.Id == storyId && s.WorldId == worldId && s.IsActive, ct))
            return Results.NotFound();

        var trackIds = (input.TrackIds ?? []).Distinct().ToArray();
        if (trackIds.Length != (input.TrackIds?.Length ?? 0))
            return Results.BadRequest(new { message = "فهرست قطعات تکراری است." });

        if (trackIds.Length > 0)
        {
            var activeCount = await ActiveTracks(db, worldId).CountAsync(t => trackIds.Contains(t.Id), ct);
            if (activeCount != trackIds.Length)
                return Results.BadRequest(new { message = "همهٔ قطعات باید متعلق به همین جهان و فعال باشند." });
        }

        var existing = await db.StoryMusicTracks.Where(l => l.StoryId == storyId).ToListAsync(ct);
        db.StoryMusicTracks.RemoveRange(existing);
        for (var i = 0; i < trackIds.Length; i++)
        {
            db.StoryMusicTracks.Add(new StoryMusicTrack
            {
                StoryId = storyId, TrackId = trackIds[i], OrderIndex = i
            });
        }

        if (!await TrySave(db, ct)) return Stale();
        return Results.NoContent();
    }, ct);
}
