namespace Afsan.Domain.Entities;

public sealed class WorldShareLink
{
    public Guid Id { get; set; }
    public Guid WorldId { get; set; }
    public string Slug { get; set; } = "";
    public string Title { get; set; } = "";
    public string AccessMode { get; set; } = "public";
    public string? PasswordHash { get; set; }
    public Guid? MaxStoryId { get; set; }
    public int? MaxChapterOrder { get; set; }
    public double? MaxTimelineSortOrder { get; set; }
    public string AllowedSectionsJson { get; set; } = "{}";
    public bool IsActive { get; set; } = true;
    public DateTimeOffset CreatedAt { get; set; }
}
