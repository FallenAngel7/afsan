namespace Afsan.Domain.Entities;

public sealed class Story
{
    public Guid Id { get; set; }
    public Guid WorldId { get; set; }
    public string Title { get; set; } = "";
    public string? Synopsis { get; set; }
    public string? CoverUrl { get; set; }
    public string Status { get; set; } = "draft";
    public bool IsActive { get; set; } = true;
    public byte[] Version { get; set; } = [];
}
