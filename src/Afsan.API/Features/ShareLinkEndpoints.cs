using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Afsan.Domain.Entities;
using Afsan.Infrastructure.Persistence;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using static Afsan.API.Features.WorldEndpoints;

namespace Afsan.API.Features;

public static class ShareLinkEndpoints
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(30);
    private const string Cookie = "afsan_reader";
    private static readonly string DummyHash = new PasswordHasher<WorldShareLink>()
        .HashPassword(new(), Convert.ToHexString(RandomNumberGenerator.GetBytes(24)));

    public sealed record Sections(bool Maps, bool Places, bool Characters, bool Groups, bool CustomEntities, bool Events, bool Stories)
    {
        internal bool Allows(WorldEntityType type) => type switch
        {
            WorldEntityType.Map => Maps,
            WorldEntityType.Place => Places,
            WorldEntityType.Character => Characters,
            WorldEntityType.Group => Groups,
            WorldEntityType.CustomEntity => CustomEntities,
            WorldEntityType.Event => Events,
            WorldEntityType.Story or WorldEntityType.Chapter => Stories,
            _ => false
        };
    }
    public sealed record ShareWrite(string? Title, string? AccessMode, string? Password, Guid? MaxStoryId,
        int? MaxChapterOrder, double? MaxTimelineSortOrder, Sections? AllowedSections);
    public sealed record UnlockWrite(string? Password);

    public static void MapShareLinks(this WebApplication app)
    {
        var links = app.MapGroup("/api/worlds/{worldId:guid}/share-links").RequireAuthorization();
        links.MapGet("", List);
        links.MapPost("", (Guid worldId, ShareWrite input, ClaimsPrincipal user, AfsanDbContext db,
            IPasswordHasher<WorldShareLink> hasher, CancellationToken ct) => Save(worldId, null, input, user, db, hasher, ct));
        links.MapPut("/{linkId:guid}", (Guid worldId, Guid linkId, ShareWrite input, ClaimsPrincipal user, AfsanDbContext db,
            IPasswordHasher<WorldShareLink> hasher, CancellationToken ct) => Save(worldId, linkId, input, user, db, hasher, ct));
        links.MapDelete("/{linkId:guid}", Revoke);

        var reader = app.MapGroup("/api/public/worlds/{slug}").AllowAnonymous();
        reader.AddEndpointFilter((context, next) =>
        {
            context.HttpContext.Response.Headers.CacheControl = "no-store";
            return next(context);
        });
        reader.MapPost("/unlock", Unlock).RequireRateLimiting("reader-unlock");
        reader.MapGet("/overview", PublicReaderEndpoints.Overview);
        reader.MapGet("/entities/{type:int}/{id:guid}", PublicReaderEndpoints.Entity);
        reader.MapGet("/stories/{storyId:guid}/chapters/{chapterId:guid}", PublicReaderEndpoints.Chapter);
    }

    private static IQueryable<WorldShareLink> Owned(AfsanDbContext db, Guid world, Guid owner) =>
        db.WorldShareLinks.Where(x => x.WorldId == world && x.IsActive && OwnedWorlds(db, owner).Any(w => w.Id == world));

    private static async Task<IResult> List(Guid worldId, ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct)
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        var rows = await Owned(db, worldId, user.UserId()).AsNoTracking().OrderByDescending(x => x.CreatedAt).ToListAsync(ct);
        return Results.Ok(rows.Select(Card));
    }

    private static Task<IResult> Save(Guid worldId, Guid? linkId, ShareWrite input, ClaimsPrincipal user,
        AfsanDbContext db, IPasswordHasher<WorldShareLink> hasher, CancellationToken ct)
    {
        // Reuse the same identity across SQL execution-strategy retries.
        var newId = Guid.NewGuid();
        var slug = Convert.ToHexString(RandomNumberGenerator.GetBytes(16)).ToLowerInvariant();
        return InTransaction(db, async () =>
        {
            var owner = user.UserId();
            if (!await OwnsWorld(db, owner, worldId, ct)) return Results.NotFound();
            if (input.Title?.Trim() is not { Length: > 0 and <= 200 } title ||
                input.AccessMode is not ("public" or "password") || input.MaxChapterOrder is < 0 ||
                input.MaxChapterOrder.HasValue && !input.MaxStoryId.HasValue ||
                input.MaxTimelineSortOrder is double sort && !double.IsFinite(sort))
                return Invalid();
            if (input.MaxStoryId is Guid story &&
                !await db.Stories.AnyAsync(x => x.WorldId == worldId && x.Id == story && x.IsActive, ct)) return Invalid();
            if (input.MaxChapterOrder is int order &&
                !await db.Chapters.AnyAsync(x => x.WorldId == worldId && x.StoryId == input.MaxStoryId &&
                    x.IsActive && x.Status == "final" && x.OrderIndex == order, ct)) return Invalid();
            var link = await Owned(db, worldId, owner).SingleOrDefaultAsync(x => x.Id == (linkId ?? newId), ct);
            if (linkId.HasValue && link is null) return Results.NotFound();
            if (!linkId.HasValue && link is not null) return Results.Ok(Card(link));
            if (link is null)
            {
                link = new WorldShareLink { Id = newId, WorldId = worldId, Slug = slug, CreatedAt = DateTimeOffset.UtcNow };
                db.WorldShareLinks.Add(link);
            }
            if (input.AccessMode == "password")
            {
                if (input.Password is { Length: >= 12 and <= 128 } password && !string.IsNullOrWhiteSpace(password))
                    link.PasswordHash = hasher.HashPassword(link, password);
                else if (!string.IsNullOrEmpty(input.Password) || link.PasswordHash is null) return Invalid();
            }
            else link.PasswordHash = null;
            link.Title = title;
            link.AccessMode = input.AccessMode;
            link.MaxStoryId = input.MaxStoryId;
            link.MaxChapterOrder = input.MaxChapterOrder;
            link.MaxTimelineSortOrder = input.MaxTimelineSortOrder;
            link.AllowedSectionsJson = JsonSerializer.Serialize(input.AllowedSections ?? new(false, false, false, false, false, false, false), Json);
            await db.SaveChangesAsync(ct);
            return linkId.HasValue ? Results.Ok(Card(link)) :
                Results.Created($"/api/worlds/{worldId}/share-links", Card(link));
        }, ct);
    }

    private static async Task<IResult> Revoke(Guid worldId, Guid linkId, ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct)
    {
        var changed = await Owned(db, worldId, user.UserId()).Where(x => x.Id == linkId)
            .ExecuteUpdateAsync(x => x.SetProperty(link => link.IsActive, false), ct);
        return changed == 0 ? Results.NotFound() : Results.NoContent();
    }

    private static async Task<IResult> Unlock(string slug, UnlockWrite input, HttpContext http, AfsanDbContext db,
        IDataProtectionProvider protection, IPasswordHasher<WorldShareLink> hasher, CancellationToken ct)
    {
        var link = await ReadLink(db, slug, ct);
        if (link is null) return Results.NotFound();
        if (link.AccessMode == "public") return Results.NoContent();
        if (input.Password is not { Length: > 0 and <= 128 } password ||
            hasher.VerifyHashedPassword(link, link.PasswordHash ?? DummyHash, password) == PasswordVerificationResult.Failed ||
            link.PasswordHash is null) return Locked();
        var token = Protector(protection, link).Protect(Stamp(link), Lifetime);
        http.Response.Cookies.Append(Cookie, token, new CookieOptions
        {
            HttpOnly = true, Secure = http.Request.IsHttps || !http.RequestServices.GetRequiredService<IWebHostEnvironment>().IsDevelopment(),
            SameSite = SameSiteMode.Lax, MaxAge = Lifetime,
            Path = "/api/public/worlds/" + link.Slug
        });
        return Results.NoContent();
    }

    internal static bool HasAccess(WorldShareLink link, HttpContext http, IDataProtectionProvider protection)
    {
        if (link.AccessMode == "public") return true;
        if (!http.Request.Cookies.TryGetValue(Cookie, out var token) || token.Length > 2048) return false;
        try { return Protector(protection, link).Unprotect(token) == Stamp(link); }
        catch (CryptographicException) { return false; }
    }

    private static ITimeLimitedDataProtector Protector(IDataProtectionProvider protection, WorldShareLink link) =>
        protection.CreateProtector("Afsan.ReaderAccess.v1", link.Id.ToString("N")).ToTimeLimitedDataProtector();

    private static string Stamp(WorldShareLink link) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(link.PasswordHash ?? "")));

    internal static Task<WorldShareLink?> ReadLink(AfsanDbContext db, string slug, CancellationToken ct) =>
        slug.Length != 32 || slug.Any(x => !char.IsAsciiHexDigitLower(x)) ? Task.FromResult<WorldShareLink?>(null) :
            db.WorldShareLinks.AsNoTracking().SingleOrDefaultAsync(x => x.Slug == slug && x.IsActive, ct);

    internal static Sections ReadSections(WorldShareLink link) => JsonSerializer.Deserialize<Sections>(link.AllowedSectionsJson, Json)!;
    internal static IResult Locked() => Results.Json(new { message = "برای باز کردن این پیوند رمز عبور را وارد کنید." }, statusCode: 401);
    private static object Card(WorldShareLink link) => new
    {
        link.Id, link.Slug, link.Title, link.AccessMode, link.MaxStoryId, link.MaxChapterOrder, link.MaxTimelineSortOrder,
        link.CreatedAt, allowedSections = ReadSections(link)
    };
    private static IResult Invalid() => Results.BadRequest(new { message = "عنوان، رمز عبور یا محدودهٔ اشتراک‌گذاری نامعتبر است. رمز باید دست‌کم ۱۲ نویسه داشته باشد." });
}
