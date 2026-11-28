namespace Afsan.Domain.Entities;

public sealed class WritingLog
{
    public Guid Id { get; set; }
    public Guid WorldId { get; set; }
    public DateOnly Date { get; set; }
    public int WordsAdded { get; set; }
    public int TotalWordCount { get; set; }
    public int FocusMinutes { get; set; }
    public int SprintsCompleted { get; set; }
}
