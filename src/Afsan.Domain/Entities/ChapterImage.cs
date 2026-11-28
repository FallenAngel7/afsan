namespace Afsan.Domain.Entities;

public sealed class ChapterImage
{
    public Guid Id { get; set; }
    public Guid ChapterId { get; set; }
    public Chapter? Chapter { get; set; }
    public Guid WorldId { get; set; }
    public string ImageUrl { get; set; } = "";
    public string StoredFile { get; set; } = "";
    public string PromptUsed { get; set; } = "";
    public string Style { get; set; } = "";
    public string AspectRatio { get; set; } = "16:9";
    public bool IsCover { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAtUtc { get; set; }
}
