using System.Security.Claims;
using Afsan.Application.Lore;
using Afsan.Domain.Entities;
using Afsan.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using static Afsan.API.Features.WorldEndpoints;

namespace Afsan.API.Features;

public static class CalendarEndpoints
{
    public static void MapWorldCalendar(this WebApplication app)
    {
        var calendar = app.MapGroup("/api/worlds/{worldId:guid}/calendar").RequireAuthorization();
        calendar.MapGet("", Get);
        calendar.MapPut("", Put);
    }

    private static async Task<IResult> Get(Guid worldId, ClaimsPrincipal user, AfsanDbContext db, CancellationToken ct)
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        var calendar = await Load(db, worldId, ct);
        if (calendar is null) return Results.NoContent();

        var dated = await db.WorldEvents.AsNoTracking()
            .Where(e => e.WorldId == worldId && e.IsActive && e.CalendarEraId != null)
            .Select(e => new { e.CalendarEraId, e.CalendarYear, e.CalendarMonth })
            .ToListAsync(ct);

        var byEra = dated.GroupBy(e => e.CalendarEraId!.Value)
            .Select(g => new { eraId = g.Key, count = g.Count() })
            .OrderByDescending(x => x.count)
            .ToArray();
        var byMonth = dated.GroupBy(e => new { EraId = e.CalendarEraId!.Value, Year = e.CalendarYear!.Value, Month = e.CalendarMonth!.Value })
            .Select(g => new { eraId = g.Key.EraId, year = g.Key.Year, month = g.Key.Month, count = g.Count() })
            .OrderBy(x => x.eraId).ThenBy(x => x.year).ThenBy(x => x.month)
            .ToArray();

        return Results.Ok(new
        {
            calendar.Name,
            calendar.Eras,
            calendar.Months,
            calendar.DaysPerWeek,
            calendar.Weekdays,
            counts = new { byEra, byMonth }
        });
    }

    private static Task<IResult> Put(Guid worldId, CalendarDefinition input, ClaimsPrincipal user, AfsanDbContext db,
        CancellationToken ct) => InTransaction(db, async () =>
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        if (!CalendarDateService.Valid(input)) return Invalid();
        var dated = await db.WorldEvents.Where(x => x.WorldId == worldId && x.CalendarEraId != null).ToListAsync(ct);
        var invalid = new List<string>();
        foreach (var entry in dated)
        {
            if (CalendarDateService.DateOf(entry) is { } date && CalendarDateService.Format(input, date) is { } formatted)
                CalendarDateService.Apply(entry, date, formatted);
            else invalid.Add(entry.Title);
        }
        if (invalid.Count != 0)
            return Results.Conflict(new { message = "تاریخ این رویدادها با تقویم تازه معتبر نیست: " + string.Join("، ", invalid) });
        var calendar = await db.WorldCalendars.SingleOrDefaultAsync(x => x.WorldId == worldId, ct);
        if (calendar is null)
        {
            calendar = new WorldCalendar { Id = Guid.NewGuid(), WorldId = worldId };
            db.WorldCalendars.Add(calendar);
        }
        CalendarDateService.Set(calendar, input);
        await db.SaveChangesAsync(ct);
        return Results.Ok(CalendarDateService.Read(calendar));
    }, ct);

    internal static async Task<CalendarDefinition?> Load(AfsanDbContext db, Guid world, CancellationToken ct)
    {
        var row = await db.WorldCalendars.AsNoTracking().SingleOrDefaultAsync(x => x.WorldId == world && x.IsActive, ct);
        return row is null ? null : CalendarDateService.Read(row);
    }

    internal static IResult Invalid() => Results.BadRequest(new { message = "روز، ماه، سال یا تعریف تقویم نامعتبر است." });
}
