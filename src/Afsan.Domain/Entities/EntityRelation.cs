namespace Afsan.Domain.Entities;

public sealed class EntityRelation
{
    public Guid Id { get; set; }
    public Guid WorldId { get; set; }
    public WorldEntityType SourceType { get; set; }
    public Guid SourceId { get; set; }
    public WorldEntityType TargetType { get; set; }
    public Guid TargetId { get; set; }
    public string RelationType { get; set; } = "";
    public string Label { get; set; } = "";
    public bool IsBidirectional { get; set; }
    public string Notes { get; set; } = "";
    public string? StylePreset { get; set; }
    public string? Color { get; set; }
    public double? StartSortOrder { get; set; }
    public double? EndSortOrder { get; set; }
    public bool IsActive { get; set; } = true;
}
