namespace Afsan.Domain.Entities;

public sealed class CustomEntity : ILoreContent
{
    public Guid Id { get; set; }
    public Guid WorldId { get; set; }
    public Guid CustomEntityTypeId { get; set; }
    public CustomEntityType? CustomEntityType { get; set; }
    public string Name { get; set; } = "";
    public string? Subtitle { get; set; }
    public string? Summary { get; set; }
    public string? ContentJson { get; set; }
    public string? AvatarUrl { get; set; }
    public string? AttributesJson { get; set; }
    public string Notes { get; set; } = "";
    public bool IsActive { get; set; } = true;
    public byte[] Version { get; set; } = [];
}
