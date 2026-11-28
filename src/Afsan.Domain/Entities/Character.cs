namespace Afsan.Domain.Entities;

public sealed class Character : ILoreContent
{
    public Guid Id { get; set; }
    public Guid WorldId { get; set; }
    public Guid? HomePlaceId { get; set; }
    public Place? HomePlace { get; set; }
    public string Name { get; set; } = "";
    public string[] Aliases { get; set; } = [];
    public string? Summary { get; set; }
    public string? Subtitle { get; set; }
    public string? ContentJson { get; set; }
    public string? AvatarUrl { get; set; }
    public string? AttributesJson { get; set; }
    public string? ArcJson { get; set; }
    public string Notes { get; set; } = "";
    /// <summary>Alive | Deceased | Missing | Unknown | Retired.</summary>
    public string Status { get; set; } = "Alive";
    /// <summary>Main | Supporting | Minor | Historical.</summary>
    public string Tier { get; set; } = "Supporting";
    public bool IsArchived { get; set; }
    public string? VoiceJson { get; set; }
    public string? TraitsJson { get; set; }
    public string? PublicMask { get; set; }
    public string? HiddenTruth { get; set; }
    /// <summary>Short continuity scratchpad edited from the story studio Codex.</summary>
    public string? ContinuityNote { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
    public byte[] Version { get; set; } = [];
}
