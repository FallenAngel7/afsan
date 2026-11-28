using System.Net;
using System.Text.Json;
using System.Text.RegularExpressions;
using Afsan.Domain.Entities;

namespace Afsan.Application.Lore;

public sealed record LoreNode(string Type, string? Text = null, LoreNode[]? Content = null,
    Dictionary<string, object>? Attrs = null, LoreMark[]? Marks = null);
public sealed record LoreMark(string Type);

public static partial class TipTapToHtmlAndMarkdownService
{
    // Keep only fields understood by the reader. In particular, stored hrefs and
    // arbitrary attributes are never carried into published documents.
    public static LoreNode? Read(string? raw, Func<EntityKey, string?> resolve, bool redactMissing = false)
    {
        if (string.IsNullOrWhiteSpace(raw)) return null;
        try
        {
            using var parsed = JsonDocument.Parse(raw);
            return LoreDocument.TryRead(parsed.RootElement, out _) ? Visit(parsed.RootElement) : null;
        }
        catch (JsonException) { return null; }

        LoreNode Visit(JsonElement value)
        {
            var type = value.GetProperty("type").GetString()!;
            if (type == "entityMention")
            {
                var original = value.GetProperty("attrs");
                var id = Guid.Parse(original.GetProperty("id").GetString()!);
                var kind = (WorldEntityType)original.GetProperty("type").GetInt32();
                var label = resolve(new(kind, id));
                return label is null
                    ? new("text", redactMissing ? "ارجاع پوشیده" : "@" + original.GetProperty("label").GetString())
                    : new(type, Attrs: new() { ["id"] = id, ["type"] = kind, ["label"] = label });
            }
            Dictionary<string, object>? attrs = null;
            if (type is "heading" or "orderedList" && value.TryGetProperty("attrs", out var a) && a.ValueKind == JsonValueKind.Object)
            {
                var key = type == "heading" ? "level" : "start";
                if (a.TryGetProperty(key, out var number) && number.ValueKind == JsonValueKind.Number && number.TryGetInt32(out var n))
                    attrs = new() { [key] = type == "heading" ? Math.Clamp(n, 2, 3) : Math.Clamp(n, 1, 9999) };
            }
            var text = type == "text" ? value.GetProperty("text").GetString() : null;
            var children = value.TryGetProperty("content", out var body) ? body.EnumerateArray().Select(Visit).ToArray() : null;
            var marks = value.TryGetProperty("marks", out var markList) ?
                markList.EnumerateArray().Select(x => new LoreMark(x.GetProperty("type").GetString()!)).ToArray() : null;
            return new(type, text, children, attrs, marks);
        }
    }

    public static string Plain(LoreNode node) => node.Type switch
    {
        "text" => node.Text ?? "",
        "entityMention" => "@" + node.Attrs!["label"],
        "hardBreak" => "\n",
        _ => string.Concat((node.Content ?? []).Select(Plain))
    };

    public static string Html(LoreNode? node)
    {
        if (node is null) return "";
        var body = string.Concat((node.Content ?? []).Select(Html));
        if (node.Type == "text")
        {
            body = Encode(node.Text);
            foreach (var mark in node.Marks ?? [])
                body = mark.Type switch
                {
                    "bold" => $"<strong>{body}</strong>", "italic" => $"<em>{body}</em>",
                    "strike" => $"<s>{body}</s>", "code" => $"<code>{body}</code>",
                    "underline" => $"<u>{body}</u>", _ => body
                };
            return body;
        }
        return node.Type switch
        {
            "paragraph" => $"<p dir='auto'>{body}</p>",
            "heading" => $"<h{Number(node, "level", 2)} dir='auto'>{body}</h{Number(node, "level", 2)}>",
            "bulletList" => $"<ul>{body}</ul>", "orderedList" => $"<ol start='{Number(node, "start", 1)}'>{body}</ol>",
            "listItem" => $"<li>{body}</li>", "blockquote" => $"<blockquote>{body}</blockquote>",
            "codeBlock" => $"<pre dir='ltr'><code>{body}</code></pre>", "horizontalRule" => "<hr>", "hardBreak" => "<br>",
            "entityMention" => $"<bdi>{Encode(Plain(node))}</bdi>", _ => body
        };
    }

    public static string Markdown(LoreNode? node)
    {
        if (node is null) return "";
        var children = node.Content ?? [];
        if (node.Type == "text")
        {
            var body = EscapeMarkdown(node.Text);
            foreach (var mark in node.Marks ?? [])
            {
                body = mark.Type switch
                {
                    "bold" => $"**{body}**", "italic" => $"*{body}*", "strike" => $"~~{body}~~",
                    "code" => Fence(node.Text ?? "", false), "underline" => $"<u>{body}</u>", _ => body
                };
            }
            return body;
        }
        var text = string.Concat(children.Select(Markdown));
        return node.Type switch
        {
            "paragraph" => text + "\n\n",
            "heading" => new string('#', Number(node, "level", 2)) + " " + text.Trim() + "\n\n",
            "bulletList" or "orderedList" => string.Join('\n', children.Select((item, index) =>
                Prefix(Markdown(item).TrimEnd(), node.Type == "orderedList" ? $"{Number(node, "start", 1) + index}. " : "- "))) + "\n\n",
            "blockquote" => string.Join('\n', text.TrimEnd().Split('\n').Select(line => "> " + line)) + "\n\n",
            "codeBlock" => Fence(Plain(node), true) + "\n\n", "horizontalRule" => "---\n\n", "hardBreak" => "  \n",
            "entityMention" => EscapeMarkdown(Plain(node)), _ => text
        };
    }

    public static int Number(LoreNode node, string name, int fallback) =>
        node.Attrs?.GetValueOrDefault(name) is int number ? number : fallback;

    public static string Encode(string? text) => WebUtility.HtmlEncode(text ?? "");
    public static string EscapeMarkdown(string? text) => MarkdownPunctuation().Replace(text ?? "", @"\$0");

    private static string Prefix(string text, string marker) =>
        marker + text.Replace("\n", "\n" + new string(' ', marker.Length), StringComparison.Ordinal);

    private static string Fence(string text, bool block)
    {
        var longest = Backticks().Matches(text).Select(x => x.Length).DefaultIfEmpty(0).Max();
        var fence = new string('`', Math.Max(block ? 3 : 1, longest + 1));
        return block ? $"{fence}\n{text}\n{fence}" : $"{fence} {text} {fence}";
    }

    [GeneratedRegex(@"[\\`*_{}\[\]()<>#+.!|~\-]")]
    private static partial Regex MarkdownPunctuation();
    [GeneratedRegex("`+")]
    private static partial Regex Backticks();
}
