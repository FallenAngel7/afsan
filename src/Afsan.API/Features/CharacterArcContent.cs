using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.Json.Serialization;

namespace Afsan.API.Features;

public sealed record CharacterArcDto(
    string? ArcType, string? Ghost, string? Lie, string? Want, string? Truth, string? Need,
    string? StartingState, string? TurningPoint, string? ClimaxChoice, string? EndingState);

internal static class CharacterArcContent
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow,
        PropertyNameCaseInsensitive = false
    };

    internal static CharacterArcDto? Read(string? stored) =>
        stored is null ? null : JsonSerializer.Deserialize<CharacterArcDto>(stored, Json);

    internal static bool TryWrite(JsonElement input, string? stored, out string? result)
    {
        result = null;
        if (input.ValueKind == JsonValueKind.Null) return true;
        if (input.ValueKind != JsonValueKind.Object) return false;

        try
        {
            var fields = stored is null ? new JsonObject() : JsonNode.Parse(stored)!.AsObject();
            foreach (var field in input.EnumerateObject())
                fields[field.Name] = field.Value.ValueKind == JsonValueKind.Null ? null : JsonNode.Parse(field.Value.GetRawText());

            var arc = fields.Deserialize<CharacterArcDto>(Json)!;
            if (arc.ArcType is not (null or "Positive" or "Negative" or "Flat")) return false;
            result = JsonSerializer.Serialize(arc, Json);
            return true;
        }
        catch (JsonException)
        {
            return false;
        }
    }
}
