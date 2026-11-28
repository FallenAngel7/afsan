namespace Afsan.Domain.Entities;

public enum WorldEntityType
{
    Place = 1,
    Character = 2,
    Group = 3,
    Map = 4,
    Event = 5,
    Chapter = 6,
    Story = 7,
    CustomEntity = 8,
    LoreBoard = 9
}

public interface ILoreContent
{
    string? Summary { get; set; }
    string? ContentJson { get; set; }
    string? AvatarUrl { get; set; }
    string? AttributesJson { get; set; }
    string Notes { get; set; }
    byte[] Version { get; }
}
