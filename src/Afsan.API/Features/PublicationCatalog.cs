using Afsan.Application.Lore;
using Afsan.Domain.Entities;
using Afsan.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Afsan.API.Features;

internal static class PublicationCatalog
{
    internal static readonly WorldEntityType[] LoreTypes =
        [WorldEntityType.Character, WorldEntityType.Place, WorldEntityType.Group, WorldEntityType.CustomEntity, WorldEntityType.Event];

    internal sealed record Record(Guid Id, string Name, string? Summary, string? Content, string? Attributes, string? Notes,
        string? DateLabel, string? Era, double? SortOrder)
    {
        public WorldEntityType Type { get; init; }
        public EntityKey Key => new(Type, Id);
    }

    internal static async Task<List<Record>> Read(AfsanDbContext db, Guid world, WorldEntityType type, bool prose,
        Guid? id, CancellationToken ct, bool privateFields = false)
    {
        IQueryable<Record> rows = type switch
        {
            WorldEntityType.Character => db.Characters.Where(x => x.WorldId == world && (!id.HasValue || x.Id == id))
                .Select(x => new Record(x.Id, x.Name, prose ? x.Summary : null, prose ? x.ContentJson : null,
                    privateFields ? x.AttributesJson : null, privateFields ? x.Notes : null, null, null, null)),
            WorldEntityType.Place => db.Places.Where(x => x.WorldId == world && (!id.HasValue || x.Id == id))
                .Select(x => new Record(x.Id, x.Name, prose ? x.Summary : null, prose ? x.ContentJson : null,
                    privateFields ? x.AttributesJson : null, privateFields ? x.Notes : null, null, null, null)),
            WorldEntityType.Group => db.Factions.Where(x => x.WorldId == world && (!id.HasValue || x.Id == id))
                .Select(x => new Record(x.Id, x.Name, prose ? x.Summary : null, prose ? x.ContentJson : null,
                    privateFields ? x.AttributesJson : null, privateFields ? x.Notes : null, null, null, null)),
            WorldEntityType.CustomEntity => db.CustomEntities.Where(x => x.WorldId == world && x.IsActive && x.CustomEntityType!.IsActive && (!id.HasValue || x.Id == id))
                .Select(x => new Record(x.Id, x.Name, prose ? x.Summary : null, prose ? x.ContentJson : null,
                    privateFields ? x.AttributesJson : null, privateFields ? x.Notes : null, null, null, null)),
            WorldEntityType.Event => db.WorldEvents.Where(x => x.WorldId == world && x.IsActive && (!id.HasValue || x.Id == id))
                .Select(x => new Record(x.Id, x.Title, prose ? x.Summary : null, prose ? x.ContentJson : null,
                    null, null, x.DateLabel, x.Era, x.SortOrder)),
            _ => throw new ArgumentOutOfRangeException(nameof(type))
        };
        return (await rows.AsNoTracking().ToListAsync(ct)).Select(x => x with { Type = type })
            .OrderBy(x => x.SortOrder).ThenBy(x => x.Name, StringComparer.Ordinal).ThenBy(x => x.Id).ToList();
    }
}
