using System.Text.RegularExpressions;
using Afsan.Application.Lore;
using DocumentFormat.OpenXml;
using DocumentFormat.OpenXml.Packaging;
using DocumentFormat.OpenXml.Wordprocessing;
using static Afsan.Application.Lore.TipTapToHtmlAndMarkdownService;

namespace Afsan.API.Features;

internal static partial class PublicationWord
{
    internal static byte[] Write(PublicationExports.Document document)
    {
        using var output = new MemoryStream();
        using (var file = WordprocessingDocument.Create(output, WordprocessingDocumentType.Document))
        {
            var part = file.AddMainDocumentPart();
            var body = new Body();
            part.Document = new Document(body);
            body.Append(Line(document.Subtitle ?? "", "28"));
            body.Append(Line(document.Title, "56"));
            if (document.Summary is not null) body.Append(Line(document.Summary));
            if (document.Toc)
            {
                body.Append(Heading("فهرست", true));
                for (var i = 0; i < document.Sections.Count; i++)
                {
                    var paragraph = Paragraph();
                    var link = new Hyperlink { Anchor = "chapter_" + i };
                    foreach (var run in Runs(document.Sections[i].Title, [], "24")) link.Append(run);
                    paragraph.Append(link);
                    body.Append(paragraph);
                }
            }
            for (var i = 0; i < document.Sections.Count; i++)
            {
                var section = document.Sections[i];
                var heading = Heading(section.Title, true);
                var anchor = new BookmarkStart { Id = i.ToString(), Name = "chapter_" + i };
                heading.InsertAfter(anchor, heading.ParagraphProperties);
                heading.Append(new BookmarkEnd { Id = anchor.Id });
                body.Append(heading);
                if (section.Summary is not null) body.Append(Line(section.Summary));
                if (section.Body is { } root)
                    foreach (var node in root.Content ?? []) AppendBlock(body, node, 0);
            }
            body.Append(new SectionProperties(new PageSize { Width = 11906, Height = 16838 },
                new PageMargin { Top = 1100, Bottom = 1100, Left = 1250, Right = 1250, Header = 600, Footer = 600, Gutter = 0 }));
            part.Document.Save();
        }
        return output.ToArray();
    }

    private static void AppendBlock(Body body, LoreNode node, int depth, string? marker = null)
    {
        var children = node.Content ?? [];
        if (node.Type is "bulletList" or "orderedList")
        {
            for (var i = 0; i < children.Length; i++)
            {
                var blocks = children[i].Content ?? [];
                for (var j = 0; j < blocks.Length; j++)
                    AppendBlock(body, blocks[j], depth + 1, j == 0 ? node.Type == "orderedList" ?
                        $"{Number(node, "start", 1) + i}. " : "• " : null);
            }
            return;
        }
        if (node.Type is "blockquote" or "doc" or "listItem")
        {
            foreach (var child in children) AppendBlock(body, child, depth + (node.Type == "blockquote" ? 1 : 0));
            return;
        }
        var paragraph = Paragraph(depth);
        if (node.Type == "heading")
        {
            paragraph.ParagraphProperties!.Append(new OutlineLevel { Val = Number(node, "level", 2) - 1 });
        }
        var size = node.Type == "heading" ? "32" : "24";
        if (marker is not null)
            foreach (var run in Runs(marker, [], size)) paragraph.Append(run);
        if (node.Type == "horizontalRule")
            foreach (var run in Runs("────────", [], size)) paragraph.Append(run);
        else AppendInline(paragraph, node, size);
        body.Append(paragraph);
    }

    private static void AppendInline(Paragraph paragraph, LoreNode node, string size)
    {
        if (node.Type is "text" or "entityMention")
        {
            foreach (var run in Runs(Plain(node), node.Marks ?? [], size)) paragraph.Append(run);
        }
        else if (node.Type == "hardBreak") paragraph.Append(new Run(new Break()));
        else foreach (var child in node.Content ?? []) AppendInline(paragraph, child, size);
    }

    private static Paragraph Heading(string text, bool newPage)
    {
        var paragraph = Line(text, "38");
        var properties = paragraph.ParagraphProperties!;
        if (newPage) properties.PrependChild(new PageBreakBefore());
        properties.Append(new OutlineLevel { Val = 0 });
        return paragraph;
    }

    private static Paragraph Line(string text, string size = "24")
    {
        var paragraph = Paragraph();
        foreach (var run in Runs(text, [], size)) paragraph.Append(run);
        return paragraph;
    }

    private static Paragraph Paragraph(int depth = 0) => new(new ParagraphProperties(new BiDi(),
        new Indentation { Right = (depth * 280).ToString() }, new Justification { Val = JustificationValues.Right }));

    private static IEnumerable<Run> Runs(string content, LoreMark[] marks, string size)
    {
        foreach (var line in content.ReplaceLineEndings("\n").Split('\n').Select((value, index) => (value, index)))
        {
            if (line.index > 0) yield return new Run(new Break());
            foreach (Match segment in TextRuns().Matches(line.value))
            {
                var props = new RunProperties(new RunFonts { Ascii = "Arial", HighAnsi = "Arial", ComplexScript = "Arial" });
                if (marks.Any(x => x.Type == "bold")) props.Append(new Bold(), new BoldComplexScript());
                if (marks.Any(x => x.Type == "italic")) props.Append(new Italic(), new ItalicComplexScript());
                if (marks.Any(x => x.Type == "strike")) props.Append(new Strike());
                props.Append(new FontSize { Val = size }, new FontSizeComplexScript { Val = size });
                if (marks.Any(x => x.Type == "underline")) props.Append(new Underline { Val = UnderlineValues.Single });
                if (Arabic().IsMatch(segment.Value)) props.Append(new RightToLeftText());
                props.Append(new Languages { Bidi = "fa-IR" });
                yield return new Run(props, new Text(segment.Value) { Space = SpaceProcessingModeValues.Preserve });
            }
        }
    }

    [GeneratedRegex(@"[\u0600-\u08ff\u200c\u200f]+|[^\u0600-\u08ff\u200c\u200f]+")]
    private static partial Regex TextRuns();
    [GeneratedRegex(@"[\u0600-\u08ff]")]
    private static partial Regex Arabic();
}
