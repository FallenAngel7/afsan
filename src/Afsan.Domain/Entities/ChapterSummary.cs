namespace Afsan.Domain.Entities;

public sealed class ChapterSummary
{
    public Guid Id { get; set; }
    public Guid ChapterId { get; set; }
    public Chapter? Chapter { get; set; }
    public Guid WorldId { get; set; }
    public string Logline { get; set; } = "";
    public string KeyBeatsJson { get; set; } = "[]";
    public string CharacterArcsJson { get; set; } = "[]";
    public string OpenThreadsJson { get; set; } = "[]";
    public string? ToneAndPacing { get; set; }
    public int SourceWordCount { get; set; }
    public string SourceContentHash { get; set; } = "";
    public DateTime GeneratedAtUtc { get; set; }
    public DateTime UpdatedAtUtc { get; set; }
    public bool IsActive { get; set; } = true;
    public byte[] Version { get; set; } = [];
}
