namespace Afsan.API.Features;

/// <summary>
/// Computes how "finished" a character profile is (0–100) and which pieces are missing.
/// Weights add up to 100; keys in <see cref="Result.Missing"/> are stable and localized by the client.
/// </summary>
internal static class CharacterCompleteness
{
    internal sealed record Input(
        string? AvatarUrl, string? Subtitle, string? Summary, string? Notes, bool HasHome, int FactionCount,
        int AttributeCount, CharacterVoiceDto? Voice, CharacterTraitsDto? Traits, CharacterArcDto? Arc,
        string? PublicMask, string? HiddenTruth, int AppearanceCount);

    internal sealed record Result(int Score, string Tier, string[] Missing);

    private const int StoryWords = 30;

    internal static Result Score(Input input)
    {
        var arcPillars = input.Arc is { } arc
            ? new[] { arc.Ghost, arc.Lie, arc.Want, arc.Truth, arc.Need }.Count(value => !string.IsNullOrWhiteSpace(value))
            : 0;
        (string Key, int Weight, bool Done)[] checks =
        [
            ("avatar", 10, !string.IsNullOrWhiteSpace(input.AvatarUrl)),
            ("subtitle", 10, !string.IsNullOrWhiteSpace(input.Subtitle)),
            ("summary", 10, !string.IsNullOrWhiteSpace(input.Summary)),
            ("story", 10, ConnectedLore.WordCount(input.Notes) >= StoryWords),
            ("home", 5, input.HasHome),
            ("faction", 5, input.FactionCount > 0),
            ("attributes", 10, input.AttributeCount >= 3),
            ("voice", 10, !string.IsNullOrWhiteSpace(input.Voice?.Tone) || input.Voice?.Catchphrases is { Length: > 0 }),
            ("traits", 10, input.Traits?.SetCount >= 3),
            ("arc", 10, input.Arc?.ArcType is not null && arcPillars >= 3),
            ("mask", 5, !string.IsNullOrWhiteSpace(input.PublicMask) || !string.IsNullOrWhiteSpace(input.HiddenTruth)),
            ("appearance", 5, input.AppearanceCount > 0),
        ];
        var score = checks.Where(check => check.Done).Sum(check => check.Weight);
        var tier = score switch
        {
            < 40 => "Sketch",
            < 70 => "FleshedOut",
            < 90 => "Living",
            _ => "Complete",
        };
        return new(score, tier, checks.Where(check => !check.Done).Select(check => check.Key).ToArray());
    }
}
