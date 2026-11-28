namespace Afsan.Domain.Entities;

public sealed class WorldMusicTrack
{
    public Guid Id { get; set; }
    public Guid WorldId { get; set; }
    public string Title { get; set; } = "";
    public string? Artist { get; set; }
    public string FileUrl { get; set; } = "";
    public string ContentType { get; set; } = "";
    public string StoredFile { get; set; } = "";
    public int? DurationSeconds { get; set; }
    public long FileSizeBytes { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public bool IsActive { get; set; } = true;
    public byte[] Version { get; set; } = [];
}
