namespace Afsan.Domain.Entities;

public sealed class PlaceMapLink
{
    public Guid Id { get; set; }
    public Guid PlaceId { get; set; }
    public Guid MapId { get; set; }
    public string FeatureKind { get; set; } = "";
    public string FeatureId { get; set; } = "";
    public Map Map { get; set; } = null!;
}
