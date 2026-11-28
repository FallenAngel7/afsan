using System.Text.Json;
using System.Text.Json.Serialization;

namespace Afsan.API.Features;

/// <summary>How a character speaks: overall tone, recurring lines, and physical/verbal habits.</summary>
public sealed record CharacterVoiceDto(string? Tone, string[]? Catchphrases, string[]? Mannerisms);

/// <summary>
/// Six fixed bipolar personality axes, each 0–100 (50 = neutral, null = not set).
/// Low end / high end: introversion درون‌گرا↔برون‌گرا, caution محتاط↔بی‌پروا, warmth سرد↔گرم,
/// order آشوب‌گر↔منظم, idealism بدبین↔آرمان‌گرا, pride فروتن↔مغرور.
/// </summary>
public sealed record CharacterTraitsDto(int? Introversion, int? Caution, int? Warmth, int? Order, int? Idealism, int? Pride)
{
    internal int SetCount => new[] { Introversion, Caution, Warmth, Order, Idealism, Pride }.Count(value => value is not null);
}

internal static class CharacterProfileContent
{
    internal static readonly HashSet<string> Statuses = ["Alive", "Deceased", "Missing", "Unknown", "Retired"];
    internal static readonly HashSet<string> Tiers = ["Main", "Supporting", "Minor", "Historical"];
    internal const int MaskLength = 2000;

    private const int ToneLength = 200;
    private const int ListLength = 10;
    private const int ItemLength = 200;

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow,
        PropertyNameCaseInsensitive = false,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    };

    internal static CharacterVoiceDto? ReadVoice(string? stored) =>
        stored is null ? null : JsonSerializer.Deserialize<CharacterVoiceDto>(stored, Json);

    internal static CharacterTraitsDto? ReadTraits(string? stored) =>
        stored is null ? null : JsonSerializer.Deserialize<CharacterTraitsDto>(stored, Json);

    /// <summary>Undefined keeps <paramref name="stored"/>; null clears; an object replaces.</summary>
    internal static bool TryWriteVoice(JsonElement input, string? stored, out string? result)
    {
        result = stored;
        if (input.ValueKind == JsonValueKind.Undefined) return true;
        result = null;
        if (input.ValueKind == JsonValueKind.Null) return true;
        if (input.ValueKind != JsonValueKind.Object) return false;
        try
        {
            var voice = input.Deserialize<CharacterVoiceDto>(Json)!;
            var tone = voice.Tone?.Trim();
            if (tone is { Length: > ToneLength }) return false;
            if (!TryList(voice.Catchphrases, out var catchphrases) || !TryList(voice.Mannerisms, out var mannerisms)) return false;
            if (string.IsNullOrEmpty(tone) && catchphrases is null && mannerisms is null) return true;
            result = JsonSerializer.Serialize(new CharacterVoiceDto(string.IsNullOrEmpty(tone) ? null : tone, catchphrases, mannerisms), Json);
            return true;
        }
        catch (JsonException) { return false; }
    }

    /// <summary>Undefined keeps <paramref name="stored"/>; null clears; an object replaces.</summary>
    internal static bool TryWriteTraits(JsonElement input, string? stored, out string? result)
    {
        result = stored;
        if (input.ValueKind == JsonValueKind.Undefined) return true;
        result = null;
        if (input.ValueKind == JsonValueKind.Null) return true;
        if (input.ValueKind != JsonValueKind.Object) return false;
        try
        {
            var traits = input.Deserialize<CharacterTraitsDto>(Json)!;
            int?[] values = [traits.Introversion, traits.Caution, traits.Warmth, traits.Order, traits.Idealism, traits.Pride];
            if (values.Any(value => value is < 0 or > 100)) return false;
            if (traits.SetCount > 0) result = JsonSerializer.Serialize(traits, Json);
            return true;
        }
        catch (JsonException) { return false; }
    }

    private static bool TryList(string[]? input, out string[]? result)
    {
        result = null;
        if (input is null) return true;
        if (input.Length > ListLength || input.Any(item => item is null)) return false;
        var items = input.Select(item => item.Trim()).Where(item => item.Length > 0).Distinct(StringComparer.Ordinal).ToArray();
        if (items.Any(item => item.Length > ItemLength)) return false;
        result = items.Length > 0 ? items : null;
        return true;
    }
}
