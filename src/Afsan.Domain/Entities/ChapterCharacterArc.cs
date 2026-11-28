namespace Afsan.Domain.Entities;

public sealed class ChapterCharacterArc
{
    public Guid Id { get; set; }
    public Guid WorldId { get; set; }
    public Guid StoryId { get; set; }
    public Guid ChapterId { get; set; }
    public Chapter? Chapter { get; set; }
    public Guid CharacterId { get; set; }
    public Character? Character { get; set; }
    /// <summary>pov | present | mentioned</summary>
    public string Role { get; set; } = "present";
    public string? EmotionalState { get; set; }
    public string? ArcNote { get; set; }
    /// <summary>auto | ai | manual</summary>
    public string Source { get; set; } = "auto";
    public DateTime UpdatedAtUtc { get; set; }
    public bool IsActive { get; set; } = true;
    public byte[] Version { get; set; } = [];
}
