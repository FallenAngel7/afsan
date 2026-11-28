using System.Text;
using System.Text.Json;

namespace Afsan.API.Features;

public static class IllustrationKinds
{
    public const string OpenAi = "openai";
    public const string Gemini = "gemini";
    public const string Grok = "grok";
    public const string Storybook = "storybook";
    public const string Atlas = "atlas";
    public const string Painted = "painted";
    public const string Treasure = "treasure";
    public const string Chronicle = "chronicle";

    public static bool Provider(string value) => value is OpenAi or Gemini or Grok;
    public static bool Style(string value) => value is Storybook or Atlas or Painted or Treasure or Chronicle;
}

public static class IllustrationGeometry
{
    private static readonly (string Name, double Ratio)[] GeminiAspects =
    [
        ("1:1", 1), ("5:4", 1.25), ("4:5", 0.8), ("4:3", 4d / 3), ("3:4", 0.75),
        ("3:2", 1.5), ("2:3", 2d / 3), ("16:9", 16d / 9), ("9:16", 9d / 16),
        ("21:9", 21d / 9), ("4:1", 4), ("1:4", 0.25), ("8:1", 8), ("1:8", 0.125)
    ];
    private static readonly (string Name, double Ratio)[] GrokAspects =
    [
        ("1:1", 1), ("4:3", 4d / 3), ("3:4", .75), ("3:2", 1.5), ("2:3", 2d / 3),
        ("16:9", 16d / 9), ("9:16", 9d / 16), ("21:9", 21d / 9), ("2:1", 2), ("1:2", .5),
        ("5:2", 2.5), ("19.5:9", 19.5 / 9), ("9:19.5", 9 / 19.5), ("20:9", 20d / 9), ("9:20", 9d / 20)
    ];

    public static string OpenAiSize(int width, int height)
    {
        var ratio = Math.Max(1, width) / (double)Math.Max(1, height);
        if (ratio >= 1.2) return "1536x1024";
        if (ratio <= 1 / 1.2) return "1024x1536";
        return "1024x1024";
    }

    public static string GeminiAspect(int width, int height) => Closest(GeminiAspects, width, height);
    public static string GrokAspect(int width, int height) => Closest(GrokAspects, width, height);

    private static string Closest((string Name, double Ratio)[] aspects, int width, int height)
    {
        var ratio = Math.Max(1, width) / (double)Math.Max(1, height);
        var best = aspects[0];
        var bestGap = double.MaxValue;
        foreach (var aspect in aspects)
        {
            var gap = Math.Abs(aspect.Ratio - ratio);
            if (gap < bestGap) { best = aspect; bestGap = gap; }
        }
        return best.Name;
    }

}

public static class IllustrationPrompt
{
    public static string Build(string style, string mapJson)
    {
        using var document = JsonDocument.Parse(mapJson);
        var root = document.RootElement;
        var width = Number(root, "width", 1200);
        var height = Number(root, "height", 720);
        var title = Clean(Text(root, "title"), 240);
        if (title.Length == 0) title = "نقشه";
        var labels = Labels(root, width, height);
        var regionNames = RegionNames(root);
        var terrain = Counts(root, "biomeStrokes", "kind", BiomeName);
        var legacy = Counts(root, "landmasses", "biome", BiomeName, item => Text(item, "kind") is null);
        var shorelines = Counts(root, "landmasses", "kind", kind => kind switch
        {
            "island" => "land outlines",
            "water" => "water outlines",
            _ => ""
        });
        if (legacy.Length > 0) terrain = terrain.Length == 0 ? legacy : terrain + "; older painted regions: " + legacy;
        var routes = Counts(root, "paths", "kind", RouteName);
        var symbols = ArrayCount(root, "stamps");
        var stampKinds = Counts(root, "stamps", "assetId", StampName);
        var hasVolcano = terrain.Contains("volcanic", StringComparison.Ordinal)
            || legacy.Contains("volcanic", StringComparison.Ordinal)
            || stampKinds.Contains("volcano", StringComparison.Ordinal);
        var ink = Text(root, "themeId") == "ink";

        var prompt = new StringBuilder();
        prompt.AppendLine("Redraw the attached fantasy-map draft as one finished, publishable illustration.");
        prompt.AppendLine();
        prompt.AppendLine("The attached image is the only geography. Keep the same land silhouette, islands, bays, lakes, rivers, roads, borders, forests, deserts, snow, grassland, and the relative position of every settlement and marker. Repaint and enrich what is already there. Do not invent a different continent, do not move coastlines, and do not add land in open water.");
        prompt.AppendLine();
        prompt.AppendLine("Framing and scale are locked to the attachment. Keep the same camera distance and the same share of open ocean around the land. The landmass must stay the same relative size in the frame — do not zoom in, crop tighter, enlarge the continent, or fill empty sea with more land. Preserve the empty water margins you see in the draft.");
        prompt.AppendLine();
        prompt.AppendLine(hasVolcano
            ? "Volcanoes or volcanic ground appear in this draft. Keep them only where they already are."
            : "This draft has no volcano and no volcanic biome. Do not invent a volcano, lava cone, crater, magma glow, or russet volcanic patch anywhere.");
        prompt.AppendLine("Do not invent mountains, castles, villages, forests, lakes, or other landmarks that are not already marked in the draft. Only restyle what is there.");
        prompt.AppendLine();
        prompt.AppendLine("The attachment is a working diagram from a map editor: flat colors, simple icons, and guide-like labels. Replace that unfinished look with the finished style below. Do not draw the editor, a screenshot frame, a cursor, a watermark, a signature, or a caption outside the map. Do not copy any published map.");
        prompt.AppendLine();
        prompt.Append("Map title, letter it exactly, in its original script, inside the artwork: «").Append(title).AppendLine("»");
        prompt.Append("Canvas aspect: ").Append(width).Append(" by ").Append(height).AppendLine(".");
        prompt.AppendLine("In the reference, grassland is yellow-green, desert is sand gold, snow is pale, forest is deep green, and volcanic ground (if any) is dark russet. Keep each of those regions in the same place.");
        if (ink) prompt.AppendLine("The reference may be grayscale ink. Restore natural colors for the chosen style while keeping the same shapes.");
        prompt.AppendLine(labels.Length == 0 && regionNames.Length == 0
            ? "No place names were provided. Do not invent labels, region names, or a sea name."
            : "Letter every name exactly as shown, using right-to-left shaping for Persian and Arabic. Keep names in their original places.\n" + labels);
        if (regionNames.Length > 0) prompt.AppendLine("Territory names visible in the reference: " + regionNames + ". Preserve the color-coded boundaries of those territories.");
        prompt.AppendLine(terrain.Length == 0 ? "Terrain notes: land without a named biome." : "Terrain already painted: " + terrain + ".");
        if (shorelines.Length > 0) prompt.AppendLine("Editable shorelines in the scene: " + shorelines + ". Preserve the land and water boundaries visible in the attached image.");
        prompt.AppendLine(routes.Length == 0 ? "Routes already drawn: none." : "Routes already drawn: " + routes + ".");
        prompt.Append("Symbols already placed: ").Append(symbols).AppendLine(" markers. Redraw them as believable map icons in the same places. Do not multiply them into a crowd.");
        if (stampKinds.Length > 0) prompt.Append("Marker kinds already present: ").Append(stampKinds).AppendLine(".");
        prompt.AppendLine();
        prompt.AppendLine(StyleText(style, hasVolcano));
        prompt.AppendLine();
        prompt.Append("The sea stays sea. A compass rose, a title cartouche, or a small ship may sit in open water or a spare corner, and must not cover a place name or change the coast. One single map image, edge to edge. No before-and-after, no collage, no translated names, and no extra labels.");
        return prompt.ToString();
    }

    private static string StyleText(string style, bool hasVolcano) => style switch
    {
        IllustrationKinds.Atlas => "Style: a clear hand-inked regional atlas on warm parchment, in daylight. Give each biome its own flat color, with crisp ink coastlines, hatched mountain ranges only where mountains are already marked, and small red-roof towns where settlements are marked."
            + (hasVolcano ? " Show a volcano only on the volcanic ground already painted." : " Do not add a volcano.")
            + " Letter the place names large and readable. Put the title in a ribbon cartouche and a compass rose in a corner that does not cover land. Even illustrative light, like a published fantasy atlas plate. Do not turn it into a night scene or a realistic satellite view. Keep generous ocean margins matching the draft.",
        IllustrationKinds.Painted => "Style: a museum relief painting of this continent, seen from high above. Frame the sea with ornate dark metal corner filigree that is part of the artwork. Use soft god-rays and realistic terrain shading that follow the source geography — snow caps, forests, deserts, and coastal shallows only where those regions already appear."
            + (hasVolcano ? " Keep any existing volcanic peak where it is." : " No volcano, lava, or crater.")
            + " Painterly and slightly antique, detailed but not a photograph and not a cartoon. Place names stay small, elegant, and exact. Leave the same wide ocean border around the land as in the draft; do not enlarge the continent to fill the frame.",
        IllustrationKinds.Treasure => "Style: a weathered pirate treasure map on torn parchment. Flat cream land, thick ink coastlines, sepia-brown mountains and tree clusters drawn as simple icons, tiny houses and towers only where settlements are marked, and a spare ocean with a few ships or reef marks already implied by open water. Limited palette of tan, cream, ink brown, and black. Include a classic compass rose and a ribbon title. Hand-drawn, playful, and graphic — not painterly realism and not a 3D relief."
            + (hasVolcano ? " Keep any volcano already marked as a simple ink cone." : " Do not invent a volcano or lava.")
            + " Keep the draft's ocean margins; do not enlarge the land to fill the parchment.",
        IllustrationKinds.Chronicle => "Style: a classic fantasy chronicle map on aged parchment with dusty slate-blue seas and cream land. Fine dark-brown ink coastlines, side-view mountain ranges only where mountains are marked, clustered tree icons for forests, small town markers for settlements, a double-line border with corner ornaments, a compass rose in open water, and elegant serif place names. Quiet, scholarly cartography — not cartoon treasure-map, not night storybook, not painted relief."
            + (hasVolcano ? " Keep any volcano already present as a simple peak." : " Do not invent a volcano or lava.")
            + " Preserve wide sea margins matching the draft.",
        _ => "Style: a lush hand-painted storybook fantasy map at night. Deep indigo sky full of stars and a bright crescent moon. Painted coastlines, glowing shore shallows, castles and towers that match the placed settlements, forests as clustered painted trees, and snowy mountains only where already marked."
            + (hasVolcano ? " Keep any volcano already present." : " Do not invent a volcano.")
            + " A dragon in the sky and a ship on open water are welcome only where they do not cover a label or change the coastline. Rich saturated gouache with visible brush texture, whimsical but geographically faithful. Put the title in an ornamental banner. Keep the draft's ocean margins; do not zoom in on the land."
    };

    private static string Labels(JsonElement root, int width, int height)
    {
        if (!root.TryGetProperty("labels", out var labels) || labels.ValueKind != JsonValueKind.Array) return "";
        var lines = new StringBuilder();
        var count = 0;
        foreach (var label in labels.EnumerateArray())
        {
            if (count == 24) break;
            var text = Clean(Text(label, "text"), 80);
            if (text.Length == 0) continue;
            var x = Double(label, "x", width / 2d);
            var y = Double(label, "y", height / 2d);
            lines.Append("- «").Append(text).Append("» (").Append(Place(x, y, width, height)).AppendLine(")");
            count++;
        }
        return lines.ToString().TrimEnd();
    }

    private static string Place(double x, double y, int width, int height)
    {
        var column = x < width * .33 ? "west" : x > width * .66 ? "east" : "center";
        var row = y < height * .33 ? "north" : y > height * .66 ? "south" : "middle";
        return row + " " + column;
    }

    private static string RegionNames(JsonElement root)
    {
        if (!root.TryGetProperty("layers", out var layers) || layers.ValueKind != JsonValueKind.Array ||
            !layers.EnumerateArray().Any(layer => Text(layer, "id") == "regions" &&
                layer.TryGetProperty("visible", out var visible) && visible.ValueKind == JsonValueKind.True) ||
            !root.TryGetProperty("regions", out var regions) || regions.ValueKind != JsonValueKind.Array)
            return "";
        return string.Join(", ", regions.EnumerateArray().Select(region => Clean(Text(region, "name"), 80))
            .Where(name => name.Length > 0).Take(24).Select(name => "«" + name + "»"));
    }

    private static string Counts(JsonElement root, string array, string field, Func<string, string> name, Func<JsonElement, bool>? include = null)
    {
        if (!root.TryGetProperty(array, out var items) || items.ValueKind != JsonValueKind.Array) return "";
        var counts = new Dictionary<string, int>(StringComparer.Ordinal);
        foreach (var item in items.EnumerateArray())
        {
            if (include is not null && !include(item)) continue;
            var kind = name(Text(item, field) ?? "");
            if (kind.Length == 0) continue;
            counts[kind] = counts.GetValueOrDefault(kind) + 1;
        }
        return string.Join(", ", counts.Select(pair => pair.Value + " " + pair.Key));
    }

    private static int ArrayCount(JsonElement root, string name) =>
        root.TryGetProperty(name, out var items) && items.ValueKind == JsonValueKind.Array ? items.GetArrayLength() : 0;

    private static string BiomeName(string kind) => kind switch
    {
        "grassland" => "grassland",
        "desert" => "desert",
        "snow" => "snow",
        "forest" => "forest",
        "volcanic" => "volcanic",
        "park" => "park",
        _ => ""
    };

    private static string RouteName(string kind) => kind switch
    {
        "river" => "rivers",
        "road" => "roads",
        "border" => "borders",
        "trade" => "trade routes",
        _ => ""
    };

    private static string StampName(string assetId) => assetId switch
    {
        "volcano" => "volcano",
        "mountain" or "peak" or "snow-range" or "crags" or "hills" or "mesa" or "cliff" => "mountains",
        "pine" or "oak" or "pine-cluster" or "broadleaf-forest" or "dead-trees" => "trees",
        "castle" or "capital" or "watchtower" or "ruins" or "shrine" => "castles",
        "village" or "port" or "nomad-camp" or "windmill" or "lighthouse" or "bridge" => "settlements",
        "ship" => "ships",
        "compass" or "simple-compass" => "compass",
        _ => assetId.Length == 0 ? "" : assetId
    };

    private static int Number(JsonElement root, string name, int fallback) =>
        root.TryGetProperty(name, out var value) && value.TryGetInt32(out var number) && number > 0 ? number : fallback;

    private static double Double(JsonElement item, string name, double fallback) =>
        item.TryGetProperty(name, out var value) && value.TryGetDouble(out var number) ? number : fallback;

    private static string? Text(JsonElement item, string name) =>
        item.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null;

    private static string Clean(string? value, int max)
    {
        if (string.IsNullOrWhiteSpace(value)) return "";
        var builder = new StringBuilder(Math.Min(value.Length, max));
        foreach (var character in value)
        {
            if (char.IsControl(character) || character is '«' or '»') continue;
            builder.Append(character);
            if (builder.Length == max) break;
        }
        return builder.ToString().Trim();
    }
}
