namespace Afsan.Domain.Entities;
public sealed class UserSubscription { public Guid Id { get; set; } public Guid UserId { get; set; } public Guid PlanId { get; set; } public DateTimeOffset StartsAt { get; set; } public DateTimeOffset EndsAt { get; set; } public string Status { get; set; } = "Active"; }
