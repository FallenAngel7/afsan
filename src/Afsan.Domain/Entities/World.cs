namespace Afsan.Domain.Entities;

public sealed class World
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public string Name { get; set; } = "";
    /// <summary>Optional art direction id shared by every AI portrait in the world.</summary>
    public string? DefaultArtStyle { get; set; }
    public bool IsArchived { get; set; }
    public byte[] Version { get; set; } = [];
}
