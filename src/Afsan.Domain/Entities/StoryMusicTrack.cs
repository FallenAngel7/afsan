namespace Afsan.Domain.Entities;

public sealed class StoryMusicTrack
{
    public Guid StoryId { get; set; }
    public Guid TrackId { get; set; }
    public int OrderIndex { get; set; }
}
