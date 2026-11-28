namespace Afsan.Domain.Entities;

/// <summary>One portrait in a character's lookbook (generated, uploaded or cropped).</summary>
public sealed class CharacterAvatar
{
    public Guid Id { get; set; }
    public Guid WorldId { get; set; }
    public Guid CharacterId { get; set; }
    public Character? Character { get; set; }
    /// <summary>File name inside the owner's illustration folder.</summary>
    public string StoredFile { get; set; } = "";
    public string? Prompt { get; set; }
    public string? Style { get; set; }
    public string? Label { get; set; }
    /// <summary>generated | uploaded | cropped.</summary>
    public string Source { get; set; } = "generated";
    public DateTimeOffset CreatedAt { get; set; }
}
