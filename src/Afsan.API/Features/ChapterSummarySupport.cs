using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Afsan.Application.Lore;
using Afsan.Domain.Entities;
using static Afsan.API.Features.WorldEndpoints;

namespace Afsan.API.Features;

internal static class ChapterSummarySupport
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    internal sealed record CharacterArcDto(string Name, string Change, string? EmotionalState = null);
    internal sealed record SummaryReply(string? Logline, string?[]? KeyBeats, CharacterArcDto?[]? CharacterArcs,
        string?[]? OpenThreads, string? ToneAndPacing);
    internal sealed record SummaryWrite(string? Logline, string?[]? KeyBeats, CharacterArcDto?[]? CharacterArcs,
        string?[]? OpenThreads, string? ToneAndPacing, string? Version, bool SyncToChapterSummary = false);

    internal static string PlainText(Chapter chapter)
    {
        if (ConnectedLore.ReadJson(chapter.ContentJson) is not { } value ||
            !LoreDocument.TryRead(value, out var document))
            return "";
        return document.Text ?? "";
    }

    internal static string ContentHash(string plainText) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(plainText)));

    internal static string ContentHash(Chapter chapter) => ContentHash(PlainText(chapter));

    internal static string[] ReadStrings(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return [];
        try { return JsonSerializer.Deserialize<string[]>(json, Json) ?? []; }
        catch (JsonException) { return []; }
    }

    internal static CharacterArcDto[] ReadArcs(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return [];
        try { return JsonSerializer.Deserialize<CharacterArcDto[]>(json, Json) ?? []; }
        catch (JsonException) { return []; }
    }

    internal static string WriteStrings(IEnumerable<string>? items) =>
        JsonSerializer.Serialize(items?.Where(x => !string.IsNullOrWhiteSpace(x)).Select(x => x.Trim()).ToArray() ?? [], Json);

    internal static string WriteArcs(IEnumerable<CharacterArcDto>? items) =>
        JsonSerializer.Serialize(items?
            .Where(x => x is not null && !string.IsNullOrWhiteSpace(x.Name) && !string.IsNullOrWhiteSpace(x.Change))
            .Select(x => new CharacterArcDto(
                x.Name.Trim(),
                x.Change.Trim(),
                string.IsNullOrWhiteSpace(x.EmotionalState) ? null : x.EmotionalState.Trim()))
            .ToArray() ?? [], Json);

    internal static bool TryNormalize(SummaryReply? reply, out string logline, out string keyBeats,
        out string characterArcs, out string openThreads, out string? tone, out string? error)
    {
        logline = "";
        keyBeats = "[]";
        characterArcs = "[]";
        openThreads = "[]";
        tone = null;
        error = null;
        if (reply is null)
        {
            error = "ساختار پاسخ دستیار نامعتبر بود.";
            return false;
        }
        if (reply.Logline?.Trim() is not { Length: > 0 and <= 500 } line)
        {
            error = "خط داستان باید بین ۱ تا ۵۰۰ نویسه باشد.";
            return false;
        }
        var beats = (reply.KeyBeats ?? []).Where(x => !string.IsNullOrWhiteSpace(x)).Select(x => x!.Trim()).ToArray();
        if (beats.Length > 40 || beats.Any(x => x.Length > 400))
        {
            error = "نقاط کلیدی نامعتبر است.";
            return false;
        }
        var arcs = (reply.CharacterArcs ?? []).Where(x => x is not null).Select(x => x!).ToArray();
        if (arcs.Length > 40 || arcs.Any(x =>
                x.Name.Trim().Length is 0 or > 120
                || x.Change.Trim().Length is 0 or > 400
                || x.EmotionalState?.Trim().Length is > 120))
        {
            error = "تغییرات شخصیت‌ها نامعتبر است.";
            return false;
        }
        var threads = (reply.OpenThreads ?? []).Where(x => !string.IsNullOrWhiteSpace(x)).Select(x => x!.Trim()).ToArray();
        if (threads.Length > 40 || threads.Any(x => x.Length > 400))
        {
            error = "سرنخ‌های باز نامعتبر است.";
            return false;
        }
        if (reply.ToneAndPacing?.Trim().Length is > 300)
        {
            error = "ریتم و لحن باید حداکثر ۳۰۰ نویسه باشد.";
            return false;
        }
        logline = line;
        keyBeats = WriteStrings(beats);
        characterArcs = WriteArcs(arcs.Select(x => new CharacterArcDto(
            x.Name.Trim(),
            x.Change.Trim(),
            string.IsNullOrWhiteSpace(x.EmotionalState) ? null : x.EmotionalState.Trim())));
        openThreads = WriteStrings(threads);
        tone = string.IsNullOrWhiteSpace(reply.ToneAndPacing) ? null : reply.ToneAndPacing.Trim();
        return true;
    }

    internal static bool TryNormalizeWrite(SummaryWrite input, out string logline, out string keyBeats,
        out string characterArcs, out string openThreads, out string? tone, out string? error) =>
        TryNormalize(new SummaryReply(input.Logline, input.KeyBeats, input.CharacterArcs, input.OpenThreads,
            input.ToneAndPacing), out logline, out keyBeats, out characterArcs, out openThreads, out tone, out error);

    internal static object Dto(ChapterSummary summary, bool isStale) => new
    {
        summary.Id,
        summary.ChapterId,
        summary.WorldId,
        summary.Logline,
        keyBeats = ReadStrings(summary.KeyBeatsJson),
        characterArcs = ReadArcs(summary.CharacterArcsJson),
        openThreads = ReadStrings(summary.OpenThreadsJson),
        summary.ToneAndPacing,
        summary.SourceWordCount,
        summary.SourceContentHash,
        generatedAtUtc = summary.GeneratedAtUtc,
        updatedAtUtc = summary.UpdatedAtUtc,
        isStale,
        version = Version(summary.Version)
    };
}
