namespace Afsan.Domain.Entities;

public sealed class MapRoute
{
    public Guid Id { get; set; }
    public Guid WorldId { get; set; }
    public Guid MapId { get; set; }
    public string Title { get; set; } = "";
    public WorldEntityType? EntityType { get; set; }
    public Guid? EntityId { get; set; }
    public Guid? StoryId { get; set; }
    public string Color { get; set; } = "#eac183";
    public string StrokeStyle { get; set; } = "solid";
    public double? StartSortOrder { get; set; }
    public double? EndSortOrder { get; set; }
    public string PointsJson { get; set; } = "[]";
    public string? Notes { get; set; }
    public bool IsActive { get; set; } = true;
}
