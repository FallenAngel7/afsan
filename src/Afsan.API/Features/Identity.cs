using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using System.ComponentModel.DataAnnotations;
using Afsan.Domain.Entities;
using Afsan.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
namespace Afsan.API.Features;
public sealed record RegisterRequest(string Email, string DisplayName, string Password);
public sealed record LoginRequest(string Email, string Password);
public sealed class Tokens(IConfiguration config)
{
    public object Issue(User user)
    {
        var now = DateTimeOffset.UtcNow;
        var key = config["Jwt:SigningKey"] ?? throw new InvalidOperationException("Configure Jwt:SigningKey using user secrets or an environment variable.");
        if (Encoding.UTF8.GetByteCount(key) < 32) throw new InvalidOperationException("JWT signing key must contain at least 32 bytes.");
        var expires = now.AddDays(14);
        var token = new JwtSecurityToken(config["Jwt:Issuer"] ?? "Afsan", config["Jwt:Audience"] ?? "Afsan.Editor",
            [new Claim(JwtRegisteredClaimNames.Sub,user.Id.ToString()), new Claim(JwtRegisteredClaimNames.Jti,Guid.NewGuid().ToString()), new Claim(ClaimTypes.Role,user.Role)],
            now.UtcDateTime, expires.UtcDateTime, new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(key)),SecurityAlgorithms.HmacSha256));
        return new { accessToken = new JwtSecurityTokenHandler().WriteToken(token), expiresAt = expires, user = new {user.Id,user.DisplayName,user.Email} };
    }
}
public static class IdentityEndpoints
{
    public static Guid UserId(this ClaimsPrincipal user) => Guid.Parse(user.FindFirstValue("sub")!);
    public static void MapIdentity(this WebApplication app)
    {
        var auth = app.MapGroup("/api/auth").RequireRateLimiting("auth");
        auth.MapPost("/register", async (RegisterRequest r, AfsanDbContext db, IPasswordHasher<User> hasher, Tokens tokens, CancellationToken ct) => {
            var email = r.Email?.Trim().ToLowerInvariant();
            if (email is null || email.Length>320 || !new EmailAddressAttribute().IsValid(email) || string.IsNullOrWhiteSpace(r.DisplayName) || r.DisplayName.Length>160 || r.Password is null || r.Password.Length<12 || r.Password.Length>128)
                return Results.BadRequest(new {message="ایمیل و نام معتبر و رمز ۱۲ تا ۱۲۸ نویسه‌ای وارد کنید."});
            var user = new User { Id=Guid.NewGuid(), Email=email, DisplayName=r.DisplayName.Trim(), CreatedAt=DateTimeOffset.UtcNow };
            user.PasswordHash=hasher.HashPassword(user,r.Password);
            db.Users.Add(user);
            try { await db.SaveChangesAsync(ct); }
            catch(DbUpdateException e) when(e.InnerException is Microsoft.Data.SqlClient.SqlException {Number:2601 or 2627}) { return Results.Conflict(new {message="این ایمیل قبلاً ثبت شده است."}); }
            return Results.Ok(tokens.Issue(user));
        });
        auth.MapPost("/login", async(LoginRequest r,AfsanDbContext db,IPasswordHasher<User> hasher,Tokens tokens,CancellationToken ct)=>{
            if(string.IsNullOrWhiteSpace(r.Email)||r.Email.Length>320||r.Password is null||r.Password.Length>128)return Results.Unauthorized();
            var email=r.Email.Trim().ToLowerInvariant();var user=await db.Users.SingleOrDefaultAsync(u=>u.Email==email,ct);
            // Perform equivalent password work for unknown users.
            var candidate=user??new User();
            var hash=user?.PasswordHash??DummyHash;
            var check=hasher.VerifyHashedPassword(candidate,hash,r.Password);
            if(user is null||check==PasswordVerificationResult.Failed)return Results.Unauthorized();
            if(check==PasswordVerificationResult.SuccessRehashNeeded){user.PasswordHash=hasher.HashPassword(user,r.Password);await db.SaveChangesAsync(ct);}
            return Results.Ok(tokens.Issue(user));
        });
    }
    private static readonly string DummyHash = new PasswordHasher<User>().HashPassword(new User(),Guid.NewGuid().ToString());
}
