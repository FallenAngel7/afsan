namespace Afsan.Domain.Entities;

public sealed class Place : ILoreContent
{
    public Guid Id { get; set; }
    public Guid WorldId { get; set; }
    public string Name { get; set; } = "";
    public string[] Aliases { get; set; } = [];
    public string Kind { get; set; } = "";
    public string? Summary { get; set; }
    public string? ContentJson { get; set; }
    public string? AvatarUrl { get; set; }
    public string? AttributesJson { get; set; }
    public string Notes { get; set; } = "";
    public byte[] Version { get; set; } = [];
}
