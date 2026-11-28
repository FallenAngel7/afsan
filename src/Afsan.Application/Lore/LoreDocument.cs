using System.Text;
using System.Text.Json;
using Afsan.Domain.Entities;

namespace Afsan.Application.Lore;

public readonly record struct EntityKey(WorldEntityType Type, Guid Id);
public sealed record LoreDocument(string Text, IReadOnlyDictionary<EntityKey, string> Mentions)
{
    private static readonly HashSet<string> Nodes =
        ["doc", "paragraph", "heading", "text", "bulletList", "orderedList", "listItem", "blockquote", "codeBlock", "hardBreak", "horizontalRule", "entityMention"];
    private static readonly HashSet<string> Marks = ["bold", "italic", "strike", "code", "underline"];

    public static bool TryRead(JsonElement root, out LoreDocument document)
    {
        document = new("", new Dictionary<EntityKey, string>());
        if (root.ValueKind != JsonValueKind.Object || ReadString(root, "type") != "doc" || root.GetRawText().Length > 256_000)
            return false;

        var text = new StringBuilder();
        var hits = new Dictionary<EntityKey, (int Start, int End)>();
        var count = 0;
        if (!Visit(root, 0)) return false;
        var full = text.ToString();
        var mentions = hits.ToDictionary(pair => pair.Key, pair =>
        {
            var (start, end) = pair.Value;
            var from = Math.Max(0, start - 46);
            var to = Math.Min(full.Length, Math.Min(end + 46, from + 120));
            if (from > 0 && char.IsLowSurrogate(full[from])) from++;
            if (to < full.Length && char.IsLowSurrogate(full[to])) to--;
            return (from > 0 ? "…" : "") + full[from..to].Trim() + (to < full.Length ? "…" : "");
        });
        document = new(full.Trim(), mentions);
        return true;

        bool Visit(JsonElement node, int depth)
        {
            if (depth > 24 || ++count > 4000 || node.ValueKind != JsonValueKind.Object) return false;
            var type = ReadString(node, "type");
            if (type is null || !Nodes.Contains(type) || (type == "doc") != (depth == 0)) return false;
            if (node.TryGetProperty("marks", out var marks) && (marks.ValueKind != JsonValueKind.Array ||
                marks.EnumerateArray().Any(mark => mark.ValueKind != JsonValueKind.Object || !Marks.Contains(ReadString(mark, "type") ?? ""))))
                return false;
            if (type == "text")
            {
                if (ReadString(node, "text") is not { Length: > 0 } value) return false;
                text.Append(value);
            }
            if (type == "entityMention")
            {
                if (!node.TryGetProperty("attrs", out var attrs) || attrs.ValueKind != JsonValueKind.Object ||
                    !Guid.TryParse(ReadString(attrs, "id"), out var id) || id == Guid.Empty ||
                    !attrs.TryGetProperty("type", out var kind) || kind.ValueKind != JsonValueKind.Number ||
                    !kind.TryGetInt32(out var number) || !Enum.IsDefined((WorldEntityType)number) ||
                    ReadString(attrs, "label") is not { Length: > 0 and <= 240 } label)
                    return false;
                var start = text.Length;
                text.Append('@').Append(label);
                hits.TryAdd(new((WorldEntityType)number, id), (start, text.Length));
                if (hits.Count > 100) return false;
            }
            if (node.TryGetProperty("content", out var children))
            {
                if (children.ValueKind != JsonValueKind.Array || type is "text" or "entityMention" or "hardBreak" or "horizontalRule")
                    return false;
                foreach (var child in children.EnumerateArray())
                    if (!Visit(child, depth + 1)) return false;
            }
            if (type is "paragraph" or "heading" or "hardBreak") text.AppendLine();
            return true;
        }
    }

    public static bool ValidAttributes(JsonElement value) => value.ValueKind == JsonValueKind.Array &&
        value.GetArrayLength() <= 30 && value.GetRawText().Length <= 40_000 &&
        value.EnumerateArray().All(item => item.ValueKind == JsonValueKind.Object &&
            ReadString(item, "key") is { Length: > 0 and <= 100 } key && !string.IsNullOrWhiteSpace(key) &&
            ReadString(item, "value") is { Length: <= 500 });

    private static string? ReadString(JsonElement value, string key) =>
        value.TryGetProperty(key, out var item) && item.ValueKind == JsonValueKind.String ? item.GetString() : null;
}
