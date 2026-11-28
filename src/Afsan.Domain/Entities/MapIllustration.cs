namespace Afsan.Domain.Entities;

public sealed class MapIllustration
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public Guid MapId { get; set; }
    public string Provider { get; set; } = "";
    public string Style { get; set; } = "";
    public string Prompt { get; set; } = "";
    public string StoredFile { get; set; } = "";
    public string ContentType { get; set; } = "image/png";
    public int Width { get; set; }
    public int Height { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
}
