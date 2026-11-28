using Afsan.Application.Plans;
using Afsan.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
namespace Afsan.API.Features;
public sealed class PlanEnforcement(AfsanDbContext db)
{
    public async Task<PlanAccess> GetAsync(Guid userId,CancellationToken ct)
    {
        var now=DateTimeOffset.UtcNow;
        var plan=await (from s in db.UserSubscriptions.AsNoTracking() join p in db.SubscriptionPlans.AsNoTracking() on s.PlanId equals p.Id
            where s.UserId==userId&&s.Status=="Active"&&s.StartsAt<=now&&s.EndsAt>now orderby p.MaxExportResolution descending select p).FirstOrDefaultAsync(ct)
            ?? await db.SubscriptionPlans.AsNoTracking().SingleAsync(p=>p.Id==Guid.Parse("10000000-0000-0000-0000-000000000001"),ct);
        return new(plan.Id,plan.NameFa,plan.MaxMaps,plan.MaxExportResolution,plan.AllowGridExport,plan.AllowCommercialUse,plan.PriceToman==0);
    }
}
