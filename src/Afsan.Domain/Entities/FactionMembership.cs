namespace Afsan.Domain.Entities;

public sealed class FactionMembership
{
    public Guid CharacterId { get; set; }
    public Character Character { get; set; } = null!;
    public Guid FactionId { get; set; }
    public Faction Faction { get; set; } = null!;
    public string Role { get; set; } = "";
}
