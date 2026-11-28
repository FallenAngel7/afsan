namespace Afsan.Domain.Entities;

public sealed class MapStoryPin
{
    public Guid Id { get; set; }
    public Guid WorldId { get; set; }
    public Guid MapId { get; set; }
    public WorldEntityType PinType { get; set; }
    public Guid TargetId { get; set; }
    public double X { get; set; }
    public double Y { get; set; }
    public string? Color { get; set; }
    public bool IsActive { get; set; } = true;
}
