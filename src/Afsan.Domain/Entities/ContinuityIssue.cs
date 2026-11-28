namespace Afsan.Domain.Entities;

public sealed class ContinuityIssue
{
    public Guid Id { get; set; }
    public Guid WorldId { get; set; }
    public Guid ChapterId { get; set; }
    public string Severity { get; set; } = "";
    public string Category { get; set; } = "";
    public string? Quote { get; set; }
    public string Explanation { get; set; } = "";
    public string? SuggestedFix { get; set; }
    public string Status { get; set; } = "open";
    public DateTimeOffset CreatedAt { get; set; }
    public bool IsActive { get; set; } = true;
}
