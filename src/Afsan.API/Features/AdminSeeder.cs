using Afsan.Domain.Entities;
using Afsan.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Afsan.API.Features;

public sealed class SeedAdminOptions
{
    public bool Enabled { get; set; } = true;
    public string Email { get; set; } = "";
    public string DisplayName { get; set; } = "مدیر";
    public string Password { get; set; } = "";
    public string PlanId { get; set; } = "10000000-0000-0000-0000-000000000003";
}

public static class AdminSeeder
{
    private static readonly Guid AdminId = Guid.Parse("00000000-0000-0000-0000-0000000000a1");
    private static readonly Guid SubscriptionId = Guid.Parse("00000000-0000-0000-0000-0000000000a2");

    public static async Task EnsureAsync(IServiceProvider services, CancellationToken ct = default)
    {
        await using var scope = services.CreateAsyncScope();
        var options = scope.ServiceProvider.GetRequiredService<IOptions<SeedAdminOptions>>().Value;
        if (!options.Enabled) return;
        var email = options.Email.Trim().ToLowerInvariant();
        var password = options.Password;
        var displayName = string.IsNullOrWhiteSpace(options.DisplayName) ? "مدیر" : options.DisplayName.Trim();
        if (email.Length is 0 or > 320 || password.Length is < 12 or > 128 || displayName.Length > 160) return;
        if (!Guid.TryParse(options.PlanId, out var planId)) return;

        var db = scope.ServiceProvider.GetRequiredService<AfsanDbContext>();
        var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher<User>>();
        if (!await db.SubscriptionPlans.AnyAsync(plan => plan.Id == planId, ct)) return;

        var user = await db.Users.SingleOrDefaultAsync(item => item.Email == email, ct)
            ?? await db.Users.SingleOrDefaultAsync(item => item.Id == AdminId, ct);
        if (user is null)
        {
            user = new User
            {
                Id = AdminId,
                Email = email,
                DisplayName = displayName,
                Role = "Admin",
                CreatedAt = DateTimeOffset.UtcNow
            };
            user.PasswordHash = hasher.HashPassword(user, password);
            db.Users.Add(user);
        }
        else
        {
            user.Email = email;
            user.DisplayName = displayName;
            user.Role = "Admin";
            user.PasswordHash = hasher.HashPassword(user, password);
        }

        var now = DateTimeOffset.UtcNow;
        var subscription = await db.UserSubscriptions.SingleOrDefaultAsync(item => item.Id == SubscriptionId, ct)
            ?? await db.UserSubscriptions.Where(item => item.UserId == user.Id && item.Status == "Active")
                .OrderByDescending(item => item.EndsAt).FirstOrDefaultAsync(ct);
        if (subscription is null)
        {
            db.UserSubscriptions.Add(new UserSubscription
            {
                Id = SubscriptionId,
                UserId = user.Id,
                PlanId = planId,
                Status = "Active",
                StartsAt = now.AddMinutes(-1),
                EndsAt = now.AddYears(50)
            });
        }
        else
        {
            subscription.UserId = user.Id;
            subscription.PlanId = planId;
            subscription.Status = "Active";
            if (subscription.EndsAt <= now.AddDays(1))
            {
                subscription.StartsAt = now.AddMinutes(-1);
                subscription.EndsAt = now.AddYears(50);
            }
        }

        await db.SaveChangesAsync(ct);
    }
}
