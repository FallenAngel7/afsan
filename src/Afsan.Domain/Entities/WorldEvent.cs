namespace Afsan.Domain.Entities;

public sealed class WorldEvent
{
    public Guid Id { get; set; }
    public Guid WorldId { get; set; }
    public string Title { get; set; } = "";
    public string? Summary { get; set; }
    public string? ContentJson { get; set; }
    public string? Era { get; set; }
    public string? DateLabel { get; set; }
    public double SortOrder { get; set; }
    public Guid? CalendarEraId { get; set; }
    public int? CalendarYear { get; set; }
    public int? CalendarMonth { get; set; }
    public int? CalendarDay { get; set; }
    public string? Category { get; set; }
    public string? Color { get; set; }
    public Guid? PlaceId { get; set; }
    public Place? Place { get; set; }
    public bool IsActive { get; set; } = true;
    public byte[] Version { get; set; } = [];
}
