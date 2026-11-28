namespace Afsan.Domain.Entities;

public sealed class WritingSprintSession
{
    public Guid Id { get; set; }
    public Guid WorldId { get; set; }
    public Guid? StoryId { get; set; }
    public Guid? ChapterId { get; set; }
    public DateTime StartedAtUtc { get; set; }
    public DateTime EndedAtUtc { get; set; }
    public int FocusMinutes { get; set; }
    public int TargetMinutes { get; set; }
    public int WordsWritten { get; set; }
    public bool Completed { get; set; }
    public bool IsActive { get; set; } = true;
}
