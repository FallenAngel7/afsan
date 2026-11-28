namespace Afsan.Domain.Entities;

public sealed class WorldEventParticipant
{
    public Guid Id { get; set; }
    public Guid EventId { get; set; }
    public WorldEntityType EntityType { get; set; }
    public Guid EntityId { get; set; }
    public string? Role { get; set; }
    public bool IsActive { get; set; } = true;
}
