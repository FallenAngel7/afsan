using System.Globalization;
using System.Text.Json;
using Afsan.Domain.Entities;

namespace Afsan.Application.Lore;

public sealed record CalendarEra(Guid Id, string Name, string Abbreviation, int StartYearOffset);
public sealed record CalendarMonth(string Name, int Days);
public sealed record CalendarDefinition(string Name, CalendarEra[] Eras, CalendarMonth[] Months, int DaysPerWeek, string[]? Weekdays);
public sealed record CalendarDate(Guid EraId, int Year, int Month, int Day);
public sealed record FormattedCalendarDate(string Era, string DateLabel, long SortOrder);

public static class CalendarDateService
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static bool Valid(CalendarDefinition input) =>
        input.Name?.Trim().Length is > 0 and <= 150 &&
        input.Eras is { Length: > 0 and <= 100 } &&
        input.Eras.All(x => x is not null && x.Id != Guid.Empty && x.Name?.Trim().Length is > 0 and <= 100 &&
            x.Abbreviation?.Trim().Length is > 0 and <= 24) &&
        input.Eras.Select(x => x.Id).Distinct().Count() == input.Eras.Length &&
        input.Eras.Zip(input.Eras.Skip(1)).All(x => x.First.StartYearOffset < x.Second.StartYearOffset) &&
        input.Months is { Length: > 0 and <= 100 } &&
        input.Months.All(x => x is not null && x.Name?.Trim().Length is > 0 and <= 40 && x.Days is > 0 and <= 1000) &&
        input.DaysPerWeek is > 0 and <= 100 &&
        (input.Weekdays is null || input.Weekdays.Length == input.DaysPerWeek &&
            input.Weekdays.All(x => x?.Trim().Length is > 0 and <= 40));

    public static CalendarDefinition Read(WorldCalendar calendar) => new(calendar.Name,
        JsonSerializer.Deserialize<CalendarEra[]>(calendar.ErasJson, Json)!,
        JsonSerializer.Deserialize<CalendarMonth[]>(calendar.MonthsJson, Json)!, calendar.DaysPerWeek,
        calendar.WeekdaysJson is null ? null : JsonSerializer.Deserialize<string[]>(calendar.WeekdaysJson, Json));

    public static void Set(WorldCalendar calendar, CalendarDefinition input)
    {
        calendar.Name = input.Name.Trim();
        calendar.ErasJson = JsonSerializer.Serialize(input.Eras.Select(x => x with
            { Name = x.Name.Trim(), Abbreviation = x.Abbreviation.Trim() }), Json);
        calendar.MonthsJson = JsonSerializer.Serialize(input.Months.Select(x => x with { Name = x.Name.Trim() }), Json);
        calendar.DaysPerWeek = input.DaysPerWeek;
        calendar.WeekdaysJson = input.Weekdays is null ? null : JsonSerializer.Serialize(input.Weekdays.Select(x => x.Trim()), Json);
        calendar.IsActive = true;
    }

    public static FormattedCalendarDate? Format(CalendarDefinition calendar, CalendarDate date)
    {
        var index = Array.FindIndex(calendar.Eras, x => x.Id == date.EraId);
        if (index < 0 || date.Year < 1 || date.Month < 1 || date.Month > calendar.Months.Length ||
            date.Day < 1 || date.Day > calendar.Months[date.Month - 1].Days) return null;
        var era = calendar.Eras[index];
        var absoluteYear = (long)era.StartYearOffset + date.Year - 1;
        if (index + 1 < calendar.Eras.Length && absoluteYear >= calendar.Eras[index + 1].StartYearOffset) return null;
        var sort = absoluteYear * calendar.Months.Sum(x => x.Days) +
            calendar.Months.Take(date.Month - 1).Sum(x => x.Days) + date.Day - 1;
        var label = $"{Persian(date.Day)} {calendar.Months[date.Month - 1].Name.Trim()} {Persian(date.Year)} {era.Abbreviation.Trim()}";
        return new(era.Name.Trim(), label, sort);
    }

    public static CalendarDate? DateOf(WorldEvent entry) =>
        entry.CalendarEraId is Guid era && entry.CalendarYear is int year && entry.CalendarMonth is int month &&
        entry.CalendarDay is int day ? new(era, year, month, day) : null;

    public static void Apply(WorldEvent entry, CalendarDate date, FormattedCalendarDate formatted)
    {
        entry.CalendarEraId = date.EraId;
        entry.CalendarYear = date.Year;
        entry.CalendarMonth = date.Month;
        entry.CalendarDay = date.Day;
        entry.Era = formatted.Era;
        entry.DateLabel = formatted.DateLabel;
        entry.SortOrder = formatted.SortOrder;
    }

    private static string Persian(int number) => string.Concat(number.ToString(CultureInfo.InvariantCulture)
        .Select(x => (char)('۰' + x - '0')));
}
