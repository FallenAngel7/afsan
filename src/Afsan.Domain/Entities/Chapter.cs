namespace Afsan.Domain.Entities;

public sealed class Chapter
{
    public Guid Id { get; set; }
    public Guid StoryId { get; set; }
    public Story? Story { get; set; }
    public Guid WorldId { get; set; }
    public string Title { get; set; } = "";
    public int OrderIndex { get; set; }
    public string? Summary { get; set; }
    public string? ContentJson { get; set; }
    public int WordCount { get; set; }
    public Guid? PovCharacterId { get; set; }
    public Character? PovCharacter { get; set; }
    public Guid? PlaceId { get; set; }
    public Place? Place { get; set; }
    public Guid? TimelineEventId { get; set; }
    public WorldEvent? TimelineEvent { get; set; }
    public string Status { get; set; } = "outline";
    public bool IsActive { get; set; } = true;
    public byte[] Version { get; set; } = [];
}
