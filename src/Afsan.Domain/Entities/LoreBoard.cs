namespace Afsan.Domain.Entities;

public sealed class LoreBoard
{
    public Guid Id { get; set; }
    public Guid WorldId { get; set; }
    public string Title { get; set; } = "";
    public string? Description { get; set; }
    public string? ViewportJson { get; set; }
    public string? BookmarksJson { get; set; }
    public string? TemplateType { get; set; }
    public bool IsDefault { get; set; }
    public bool IsActive { get; set; } = true;
}
