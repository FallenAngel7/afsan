namespace Afsan.Domain.Entities;

public enum LoreBoardNodeKind
{
    Entity = 1,
    Note = 2,
    GroupFrame = 3,
    Portal = 4,
    Image = 5,
    MapSnippet = 6
}

public sealed class LoreBoardNode
{
    public Guid Id { get; set; }
    public Guid BoardId { get; set; }
    public LoreBoardNodeKind NodeKind { get; set; }
    public WorldEntityType? EntityType { get; set; }
    public Guid? EntityId { get; set; }
    public double X { get; set; }
    public double Y { get; set; }
    public double? Width { get; set; }
    public double? Height { get; set; }
    public string? Color { get; set; }
    public string? Text { get; set; }
    public string DisplayMode { get; set; } = "standard";
    public Guid? ParentFrameId { get; set; }
    public WorldEntityType? BoundEntityType { get; set; }
    public Guid? BoundEntityId { get; set; }
    public Guid? TargetBoardId { get; set; }
    public string? MediaUrl { get; set; }
    public string? ConfigJson { get; set; }
    public bool IsActive { get; set; } = true;
}
