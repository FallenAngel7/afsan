namespace Afsan.Domain.Entities;

public sealed class WorldCalendar
{
    public Guid Id { get; set; }
    public Guid WorldId { get; set; }
    public string Name { get; set; } = "";
    public string ErasJson { get; set; } = "[]";
    public string MonthsJson { get; set; } = "[]";
    public int DaysPerWeek { get; set; }
    public string? WeekdaysJson { get; set; }
    public bool IsActive { get; set; } = true;
}
