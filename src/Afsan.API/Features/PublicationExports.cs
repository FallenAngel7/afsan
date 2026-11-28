using System.IO.Compression;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using Afsan.Application.Lore;
using Afsan.Domain.Entities;
using Afsan.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Playwright;
using static Afsan.Application.Lore.TipTapToHtmlAndMarkdownService;
using static Afsan.API.Features.WorldEndpoints;

namespace Afsan.API.Features;

public static class PublicationExports
{
    public sealed record ManuscriptWrite(string? Format, bool IncludeSummaries, bool IncludeToc, Guid[]? ChapterIds);
    public sealed record BibleWrite(string? Format, string[]? IncludeTypes);
    internal sealed record Section(string Title, string? Summary, LoreNode? Body, IReadOnlyList<string> Details);
    internal sealed record Document(string Title, string? Subtitle, string? Summary, bool Toc, IReadOnlyList<Section> Sections);

    private static readonly Dictionary<string, (WorldEntityType Type, string Title)> Types = new()
    {
        ["characters"] = (WorldEntityType.Character, "شخصیت‌ها"), ["places"] = (WorldEntityType.Place, "مکان‌ها"),
        ["groups"] = (WorldEntityType.Group, "گروه‌ها"), ["customEntities"] = (WorldEntityType.CustomEntity, "پرونده‌های سفارشی"),
        ["events"] = (WorldEntityType.Event, "رویدادها")
    };

    private static readonly Lazy<string> Fonts = new(() => FontCss("arabic",
        "U+0600-06FF,U+0750-077F,U+0870-088F,U+08A0-08FF,U+200C-200F,U+FB50-FDFF,U+FE70-FEFF") +
        FontCss("latin", "U+0000-00FF,U+2000-206F,U+20AC,U+2212"));

    public static void MapPublicationExports(this WebApplication app)
    {
        var exports = app.MapGroup("/api/worlds/{worldId:guid}").RequireAuthorization().RequireRateLimiting("publication-export");
        exports.MapPost("/stories/{storyId:guid}/export", Manuscript);
        exports.MapPost("/export-bible", Bible);
    }

    private static async Task<IResult> Manuscript(Guid worldId, Guid storyId, ManuscriptWrite input, ClaimsPrincipal user,
        AfsanDbContext db, ILoggerFactory logs, CancellationToken ct)
    {
        if (!await OwnsWorld(db, user.UserId(), worldId, ct)) return Results.NotFound();
        if (input.Format is not ("pdf" or "docx" or "markdown") ||
            input.ChapterIds is { Length: 0 } || input.ChapterIds?.Distinct().Count() != input.ChapterIds?.Length)
            return Invalid();
        var story = await db.Stories.AsNoTracking().SingleOrDefaultAsync(x => x.WorldId == worldId && x.Id == storyId && x.IsActive, ct);
        if (story is null) return Results.NotFound();
        var chapters = await db.Chapters.AsNoTracking().Where(x => x.WorldId == worldId && x.StoryId == storyId && x.IsActive)
            .Where(x => input.ChapterIds == null || input.ChapterIds.Contains(x.Id)).OrderBy(x => x.OrderIndex).ThenBy(x => x.Id)
            .ToListAsync(ct);
        if (chapters.Count == 0 || input.ChapterIds is not null && chapters.Count != input.ChapterIds.Length) return Invalid();
        var names = await ConnectedLore.Resolve(db, worldId, Mentions(chapters.Select(x => x.ContentJson)), ct);
        var document = new Document(story.Title, "دست‌نوشته", input.IncludeSummaries ? story.Synopsis : null, input.IncludeToc,
            chapters.Select(x => new Section(x.Title, input.IncludeSummaries ? x.Summary : null,
                Read(x.ContentJson, key => names.GetValueOrDefault(key)?.Name), [])).ToArray());
        return await File(document, input.Format, FileName(story.Title), logs, ct);
    }

    private static async Task<IResult> Bible(Guid worldId, BibleWrite input, ClaimsPrincipal user, AfsanDbContext db,
        ILoggerFactory logs, CancellationToken ct)
    {
        var world = await OwnedWorlds(db, user.UserId()).AsNoTracking().Where(x => x.Id == worldId)
            .Select(x => x.Name).SingleOrDefaultAsync(ct);
        if (world is null) return Results.NotFound();
        if (input.Format is not ("markdown_zip" or "pdf") ||
            input.IncludeTypes is not { Length: > 0 and <= 5 } types ||
            types.Any(x => x is null || !Types.ContainsKey(x)) || types.Distinct().Count() != types.Length) return Invalid();
        var rows = new List<PublicationCatalog.Record>();
        foreach (var key in Types.Keys.Where(types.Contains))
            rows.AddRange(await PublicationCatalog.Read(db, worldId, Types[key].Type, true, null, ct, privateFields: true));
        var ids = rows.Select(x => x.Id).ToArray();
        var relations = await db.EntityRelations.AsNoTracking().Where(x => x.WorldId == worldId && x.IsActive &&
            (ids.Contains(x.SourceId) || ids.Contains(x.TargetId))).OrderBy(x => x.Label).ThenBy(x => x.Id).ToListAsync(ct);
        var names = await ConnectedLore.Resolve(db, worldId,
            Mentions(rows.Select(x => x.Content)).Concat(relations.SelectMany(x => new EntityKey[]
            { new(x.SourceType, x.SourceId), new(x.TargetType, x.TargetId) })), ct);
        var relationLines = ids.ToDictionary(id => id, _ => new List<string>());
        foreach (var relation in relations)
        {
            var source = names.GetValueOrDefault(new(relation.SourceType, relation.SourceId));
            var target = names.GetValueOrDefault(new(relation.TargetType, relation.TargetId));
            if (source is null || target is null) continue;
            var line = $"{source.Name} {(relation.IsBidirectional ? "↔" : "←")} {target.Name} · {relation.Label} ({relation.RelationType})";
            if (!string.IsNullOrWhiteSpace(relation.Notes)) line += " · " + relation.Notes;
            if (relationLines.TryGetValue(relation.SourceId, out var sourceLines)) sourceLines.Add(line);
            if (relationLines.TryGetValue(relation.TargetId, out var targetLines)) targetLines.Add(line);
        }
        var sections = rows.Select(x => new Section(x.Name, x.Summary,
            Read(x.Content, key => names.GetValueOrDefault(key)?.Name) ?? LegacyNotes(x.Notes),
            new[] { Types.Values.Single(v => v.Type == x.Type).Title, x.Era, x.DateLabel }.OfType<string>()
                .Concat(Attributes(x.Attributes)).Concat(relationLines[x.Id]).ToArray())).ToArray();
        var document = new Document(world, "دفتر جهان", null, true, sections);
        if (input.Format == "pdf") return await File(document, "pdf", FileName(world), logs, ct);
        using var output = new MemoryStream();
        using (var archive = new ZipArchive(output, ZipArchiveMode.Create, leaveOpen: true))
        {
            var index = new StringBuilder($"# {EscapeMarkdown(world)}\n\n");
            for (var i = 0; i < sections.Length; i++)
            {
                ct.ThrowIfCancellationRequested();
                var section = sections[i];
                var path = $"lore/{i + 1:D4}-{FileName(section.Title)}.md";
                index.Append("- ").Append('[').Append(EscapeMarkdown(section.Title)).Append("](")
                    .Append(string.Join('/', path.Split('/').Select(Uri.EscapeDataString))).AppendLine(")");
                WriteEntry(archive, path, MarkdownSection(section, "#"));
            }
            WriteEntry(archive, "index.md", index.ToString());
        }
        return Results.File(output.ToArray(), "application/zip", FileName(world) + ".zip");
    }

    private static async Task<IResult> File(Document document, string format, string filename,
        ILoggerFactory logs, CancellationToken ct)
    {
        if (format == "markdown")
            return Results.File(Encoding.UTF8.GetBytes(MarkdownDocument(document)), "text/markdown; charset=utf-8", filename + ".md");
        if (format == "docx")
            return Results.File(PublicationWord.Write(document), "application/vnd.openxmlformats-officedocument.wordprocessingml.document", filename + ".docx");
        try
        {
            using var playwright = await Playwright.CreateAsync().WaitAsync(ct);
            await using var browser = await playwright.Chromium.LaunchAsync(new() { Headless = true, Timeout = 15000,
                ExecutablePath = Environment.GetEnvironmentVariable("AFSAN_CHROMIUM_PATH") }).WaitAsync(ct);
            await using var context = await browser.NewContextAsync(new() { JavaScriptEnabled = false, ServiceWorkers = ServiceWorkerPolicy.Block });
            await context.RouteAsync("**/*", route => route.AbortAsync());
            var page = await context.NewPageAsync();
            await page.SetContentAsync(HtmlDocument(document), new() { Timeout = 15000, WaitUntil = WaitUntilState.Load }).WaitAsync(ct);
            await page.EvaluateAsync("() => document.fonts.ready.then(() => true)").WaitAsync(ct);
            var bytes = await page.PdfAsync(new() { Format = "A4", PrintBackground = true, PreferCSSPageSize = true }).WaitAsync(ct);
            return Results.File(bytes, "application/pdf", filename + ".pdf");
        }
        catch (PlaywrightException ex)
        {
            logs.CreateLogger(nameof(PublicationExports)).LogWarning(ex, "Chromium PDF rendering failed");
            return Results.Json(new { message = "ساخت PDF ناموفق بود. نصب Chromium را در سرور بررسی کنید." }, statusCode: 503);
        }
    }

    private static string HtmlDocument(Document document)
    {
        var output = new StringBuilder("""
            <!doctype html><html lang='fa' dir='rtl'><head><meta charset='utf-8'>
            <meta http-equiv='Content-Security-Policy' content="default-src 'none'; style-src 'unsafe-inline'; font-src data:">
            <style>
            """).Append(Fonts.Value).Append("""
            @page{size:A4;margin:20mm 22mm}body{font-family:Vazirmatn,sans-serif;font-size:12pt;line-height:1.9;color:#221c17}
            h1,h2,h3{color:#593812;break-after:avoid}p{widows:3;orphans:3}a{color:#704426}pre{white-space:pre-wrap}
            .cover{padding-top:60mm;break-after:page}.toc{break-after:page}.section{break-before:page}
            blockquote{border-inline-start:2px solid #a67845;padding-inline-start:10px}li{margin-block:4px}bdi{color:#5d411f}
            </style></head><body>
            """);
        output.Append("<header class='cover'><p>").Append(Encode(document.Subtitle)).Append("</p><h1>")
            .Append(Encode(document.Title)).Append("</h1><p dir='auto'>").Append(Encode(document.Summary)).Append("</p></header>");
        if (document.Toc && document.Sections.Count > 0)
        {
            output.Append("<nav class='toc'><h2>فهرست</h2><ol>");
            for (var i = 0; i < document.Sections.Count; i++)
                output.Append($"<li><a href='#entry-{i}'>").Append(Encode(document.Sections[i].Title)).Append("</a></li>");
            output.Append("</ol></nav>");
        }
        for (var i = 0; i < document.Sections.Count; i++)
        {
            var section = document.Sections[i];
            output.Append($"<article class='section' id='entry-{i}'><h2>").Append(Encode(section.Title)).Append("</h2>");
            if (section.Summary is not null) output.Append("<p dir='auto'>").Append(Encode(section.Summary)).Append("</p>");
            output.Append(Html(section.Body));
            if (section.Details.Count > 0)
            {
                output.Append("<ul>");
                foreach (var detail in section.Details) output.Append("<li dir='auto'>").Append(Encode(detail)).Append("</li>");
                output.Append("</ul>");
            }
            output.Append("</article>");
        }
        return output.Append("</body></html>").ToString();
    }

    private static string MarkdownDocument(Document document)
    {
        var output = new StringBuilder($"# {EscapeMarkdown(document.Title)}\n\n");
        if (document.Summary is not null) output.Append(EscapeMarkdown(document.Summary)).Append("\n\n");
        if (document.Toc)
        {
            output.Append("## فهرست\n\n");
            for (var i = 0; i < document.Sections.Count; i++)
                output.Append($"- [{EscapeMarkdown(document.Sections[i].Title)}](#entry-{i})\n");
            output.AppendLine();
        }
        for (var i = 0; i < document.Sections.Count; i++)
        {
            if (document.Toc) output.Append($"<a id=\"entry-{i}\"></a>\n\n");
            output.Append(MarkdownSection(document.Sections[i], "##"));
        }
        return output.ToString();
    }

    private static string MarkdownSection(Section section, string heading) =>
        $"{heading} {EscapeMarkdown(section.Title)}\n\n" +
        (section.Summary is null ? "" : EscapeMarkdown(section.Summary) + "\n\n") + Markdown(section.Body) +
        string.Concat(section.Details.Select(x => "- " + EscapeMarkdown(x).Replace("\n", "\n  ", StringComparison.Ordinal) + "\n")) + "\n";

    private static IEnumerable<EntityKey> Mentions(IEnumerable<string?> bodies)
    {
        var keys = new HashSet<EntityKey>();
        foreach (var body in bodies.OfType<string>())
        {
            using var json = JsonDocument.Parse(body);
            if (LoreDocument.TryRead(json.RootElement, out var lore)) keys.UnionWith(lore.Mentions.Keys);
        }
        return keys;
    }

    private static IEnumerable<string> Attributes(string? raw)
    {
        if (raw is null) yield break;
        using var json = JsonDocument.Parse(raw);
        if (!LoreDocument.ValidAttributes(json.RootElement)) yield break;
        foreach (var item in json.RootElement.EnumerateArray())
            yield return $"{item.GetProperty("key").GetString()} · {item.GetProperty("value").GetString()}";
    }

    private static LoreNode? LegacyNotes(string? notes) => string.IsNullOrWhiteSpace(notes) ? null :
        new("doc", Content: notes.Split('\n').Select(line => new LoreNode("paragraph", Content: [new("text", line.TrimEnd('\r'))])).ToArray());

    private static string FontCss(string subset, string range)
    {
        using var stream = typeof(PublicationExports).Assembly
            .GetManifestResourceStream($"Afsan.API.Resources.Fonts.vazirmatn-{subset}-400-normal.woff2")!;
        using var bytes = new MemoryStream();
        stream.CopyTo(bytes);
        return $"@font-face{{font-family:Vazirmatn;src:url(data:font/woff2;base64,{Convert.ToBase64String(bytes.ToArray())}) format('woff2');unicode-range:{range};}}";
    }

    private static void WriteEntry(ZipArchive archive, string path, string text)
    {
        using var writer = new StreamWriter(archive.CreateEntry(path, CompressionLevel.Optimal).Open(), new UTF8Encoding(false));
        writer.Write(text);
    }

    private static string FileName(string title)
    {
        var cleaned = string.Concat(title.EnumerateRunes().Take(60).Select(x =>
            Rune.IsLetterOrDigit(x) || x.Value is 0x200c or '_' or '-' ? x.ToString() : "-")).Trim('-');
        return string.IsNullOrWhiteSpace(cleaned) ? "afsan" : cleaned;
    }

    private static IResult Invalid() => Results.BadRequest(new { message = "قالب یا موارد انتخاب‌شده برای خروجی نامعتبرند." });
}
