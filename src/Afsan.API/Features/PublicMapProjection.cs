using System.Text.Json;
using Afsan.Domain.Entities;

namespace Afsan.API.Features;

internal static class PublicMapProjection
{
    private static readonly HashSet<string> Biomes = ["grassland", "desert", "snow", "forest", "volcanic", "park"];

    internal static object Project(Map map, List<PlaceMapLink> links, IReadOnlyDictionary<Guid, string> places)
    {
        using var document = JsonDocument.Parse(map.MapJson);
        var root = document.RootElement;
        var layers = Items(root, "layers").Where(x => Value(x, "id") is "land" or "biomes" or "paths")
            .GroupBy(x => Value(x, "id")).ToDictionary(x => x.Key, x => Flag(x.First(), "visible"));
        bool Visible(string name) => !layers.TryGetValue(name, out var visible) || visible;
        var markerLinks = links.Where(x => places.ContainsKey(x.PlaceId) && FeatureVisible(root, x.FeatureKind)).ToList();
        var positions = MapStoryEndpoints.FeaturePositions(map.MapJson, markerLinks);
        return new
        {
            map.Id, map.Title, map.Width, map.Height,
            themeId = Choice(root, "themeId", "classic", ["parchment", "ink", "dark"]),
            landmasses = Visible("land") ? Items(root, "landmasses").Select(x => new
            {
                points = Points(x, "points"), kind = Choice(x, "kind", "island", ["water"]),
                biome = Choice(x, "biome", "grassland", Biomes), rounded = Flag(x, "rounded")
            }).ToArray() : [],
            landStrokes = Visible("land") ? Items(root, "landStrokes").Select(x => new
            {
                points = Points(x, "points"), radius = Number(x, "radius", 1, 1, 5000),
                erase = Flag(x, "erase"), jitter = Number(x, "jitter", 0, 0, 100)
            }).ToArray() : [],
            landmassStrokes = Visible("land") ? Items(root, "landmassStrokes").Select(x => new
            {
                points = Items(x, "points").Select(p => new
                {
                    x = Number(p, "x", 0, -100000, 100000), y = Number(p, "y", 0, -100000, 100000)
                }).ToArray(),
                radius = Number(x, "radius", 1, 1, 5000), roughness = Number(x, "roughness", 0, 0, 100),
                mode = Choice(x, "mode", "add", ["erase"]), seed = Number(x, "seed", 0, int.MinValue, uint.MaxValue)
            }).ToArray() : [],
            biomeStrokes = Visible("land") && Visible("biomes") ? Items(root, "biomeStrokes").Select(x => new
            {
                points = Points(x, "points"), radius = Number(x, "radius", 1, 1, 5000),
                kind = Choice(x, "kind", "grassland", Biomes), mode = Choice(x, "mode", "paint", ["erase"]),
                opacity = Number(x, "opacity", 1, 0, 1)
            }).ToArray() : [],
            paths = Visible("paths") ? Items(root, "paths").Select(x => new
            {
                points = Points(x, "points"), kind = Choice(x, "kind", "road", ["river"]),
                width = Number(x, "width", 1, .25, 100)
            }).ToArray() : [],
            markers = positions.Where(x => x.Value.X >= 0 && x.Value.X <= map.Width && x.Value.Y >= 0 && x.Value.Y <= map.Height)
                .Select(x => new { placeId = x.Key, name = places[x.Key], x.Value.X, x.Value.Y })
        };
    }

    private static bool FeatureVisible(JsonElement root, string kind) =>
        kind is "labels" or "stamps" or "regions" &&
        !Items(root, "layers").Any(x => Value(x, "id") == kind && !Flag(x, "visible"));

    private static IEnumerable<JsonElement> Items(JsonElement row, string name) =>
        row.ValueKind == JsonValueKind.Object && row.TryGetProperty(name, out var items) && items.ValueKind == JsonValueKind.Array
            ? items.EnumerateArray().Where(x => x.ValueKind == JsonValueKind.Object) : [];

    private static string Value(JsonElement row, string name) =>
        row.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() ?? "" : "";

    private static bool Flag(JsonElement row, string name) =>
        row.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.True;

    private static string Choice(JsonElement row, string name, string fallback, HashSet<string> choices) =>
        Value(row, name) is { } value && choices.Contains(value) ? value : fallback;

    private static double Number(JsonElement row, string name, double fallback, double min, double max) =>
        row.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.Number && value.TryGetDouble(out var number) &&
        double.IsFinite(number) ? Math.Clamp(number, min, max) : fallback;

    private static double[] Points(JsonElement row, string name)
    {
        if (!row.TryGetProperty(name, out var list) || list.ValueKind != JsonValueKind.Array || list.GetArrayLength() % 2 != 0) return [];
        var points = new List<double>();
        foreach (var value in list.EnumerateArray())
        {
            if (value.ValueKind != JsonValueKind.Number || !value.TryGetDouble(out var number) || !double.IsFinite(number)) return [];
            points.Add(Math.Clamp(number, -100000, 100000));
        }
        return points.ToArray();
    }
}
