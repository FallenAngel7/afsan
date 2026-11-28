namespace Afsan.Domain.Entities;

public sealed class LoreBoardEdge
{
    public Guid Id { get; set; }
    public Guid BoardId { get; set; }
    public Guid SourceNodeId { get; set; }
    public Guid TargetNodeId { get; set; }
    public string? Label { get; set; }
    public string? Color { get; set; }
    public string StrokeStyle { get; set; } = "dashed";
    public bool IsBidirectional { get; set; }
    public bool IsActive { get; set; } = true;
}
