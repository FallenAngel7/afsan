using System.Globalization;
using System.Text;

namespace Afsan.Infrastructure.Lore;

/// <summary>
/// Finds characters named in plain manuscript text without touching the text itself.
/// Mirrors frontend <c>characterMatcher.ts</c>: folds Arabic ي/ى/ك, drops diacritics and tatweel,
/// treats ZWNJ/ZWJ and punctuation as word boundaries so «وارکا‌ها» matches «وارکا» but
/// «آرشیو» never matches «آرش». Longest name/alias wins at each position; first character to
/// claim a normalized term keeps it.
/// </summary>
public static class CharacterTextScanner
{
    public sealed record Candidate(Guid Id, string Name, IReadOnlyList<string>? Aliases);

    public static IReadOnlyList<Guid> Find(string? plainText, IEnumerable<Candidate> characters)
    {
        var (norm, _) = NormalizeWithMap(plainText);
        if (norm.Length == 0) return [];

        var byFirst = new Dictionary<char, List<(string Term, Guid Id)>>();
        var claimed = new HashSet<string>(StringComparer.Ordinal);
        foreach (var character in characters)
        {
            foreach (var name in (character.Aliases ?? []).Prepend(character.Name))
            {
                var term = NormalizeTerm(name);
                if (CountWordChars(term) < 2) continue;
                if (!claimed.Add(term)) continue; // first character to claim a name keeps it
                var first = term[0];
                if (!byFirst.TryGetValue(first, out var bucket))
                {
                    bucket = [];
                    byFirst[first] = bucket;
                }
                bucket.Add((term, character.Id));
            }
        }

        foreach (var bucket in byFirst.Values)
            bucket.Sort((a, b) => b.Term.Length.CompareTo(a.Term.Length));

        var found = new List<Guid>();
        var seen = new HashSet<Guid>();
        var i = 0;
        while (i < norm.Length)
        {
            // Same walk as findMatches: only try a match at a word start.
            if (norm[i] == ' ' || (i > 0 && norm[i - 1] != ' '))
            {
                i++;
                continue;
            }

            if (!byFirst.TryGetValue(norm[i], out var bucket))
            {
                i++;
                continue;
            }

            (string Term, Guid Id)? hit = null;
            foreach (var entry in bucket)
            {
                if (i + entry.Term.Length > norm.Length) continue;
                if (!norm.AsSpan(i, entry.Term.Length).SequenceEqual(entry.Term.AsSpan())) continue;
                if (i + entry.Term.Length < norm.Length && norm[i + entry.Term.Length] != ' ') continue;
                hit = entry;
                break;
            }

            if (hit is null)
            {
                i++;
                continue;
            }

            if (seen.Add(hit.Value.Id)) found.Add(hit.Value.Id);
            i += hit.Value.Term.Length;
        }

        return found;
    }

    public static string NormalizeTerm(string? value) => NormalizeWithMap(value).Text.Trim();

    /// <summary>
    /// Search-style fold used elsewhere (keeps ZWNJ-joined tokens as one word). Prefer
    /// <see cref="NormalizeTerm"/> / <see cref="Find"/> for cast recognition.
    /// </summary>
    public static string NormalizeSearch(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return "";
        var builder = new StringBuilder(value.Length);
        foreach (var ch in value.Normalize(NormalizationForm.FormKC))
        {
            var category = CharUnicodeInfo.GetUnicodeCategory(ch);
            if (category is UnicodeCategory.NonSpacingMark or UnicodeCategory.SpacingCombiningMark
                or UnicodeCategory.EnclosingMark || ch is 'ـ' or '\u200C' or '\u200D')
                continue;
            builder.Append(FoldChar(ch));
        }
        return WorldContextBuilder.Normalize(builder.ToString());
    }

    private static (string Text, List<(int Start, int End)> Map) NormalizeWithMap(string? value)
    {
        if (string.IsNullOrEmpty(value)) return ("", []);
        var text = new StringBuilder(value.Length);
        var map = new List<(int Start, int End)>(value.Length);
        var index = 0;
        foreach (var raw in value.EnumerateRunes())
        {
            var start = index;
            index += raw.Utf16SequenceLength;
            foreach (var piece in raw.ToString().Normalize(NormalizationForm.FormKC))
            {
                var category = CharUnicodeInfo.GetUnicodeCategory(piece);
                if (category is UnicodeCategory.NonSpacingMark or UnicodeCategory.SpacingCombiningMark
                    or UnicodeCategory.EnclosingMark || piece == 'ـ')
                    continue;

                var ch = FoldChar(piece);
                if (!IsWordChar(ch))
                {
                    if (text.Length > 0 && text[^1] != ' ')
                    {
                        text.Append(' ');
                        map.Add((start, index));
                    }
                    continue;
                }

                text.Append(char.ToLowerInvariant(ch));
                map.Add((start, index));
            }
        }

        return (text.ToString(), map);
    }

    private static char FoldChar(char ch) => ch switch
    {
        'ي' or 'ى' => 'ی',
        'ك' => 'ک',
        _ => ch
    };

    private static bool IsWordChar(char ch) =>
        char.IsLetter(ch) || char.IsDigit(ch);

    private static int CountWordChars(string term)
    {
        var count = 0;
        foreach (var ch in term)
            if (IsWordChar(ch)) count++;
        return count;
    }
}
