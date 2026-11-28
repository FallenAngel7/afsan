using Microsoft.Extensions.Options;

namespace Afsan.API.Features;

public static class AiProvidersEndpoints
{
    public static void MapAiProviders(this WebApplication app)
    {
        app.MapGet("/api/ai/providers", (IOptions<AiOptions> options) =>
        {
            var settings = options.Value;
            return Results.Ok(new[]
            {
                Provider(IllustrationKinds.OpenAi, "OpenAI", "اوپن‌ای‌آی", settings.OpenAiReady,
                    settings.OpenAi.ChatModel, "gpt-4.1-mini"),
                Provider(IllustrationKinds.Gemini, "Gemini", "جمینی", settings.GeminiReady,
                    settings.Gemini.ChatModel, "gemini-2.0-flash"),
                Provider(IllustrationKinds.Grok, "Grok", "گراک", settings.GrokReady,
                    settings.Grok.ChatModel, "grok-3-mini"),
            });
        }).RequireAuthorization();
    }

    private static object Provider(string id, string name, string nameFa, bool ready, string chatModel, string fallback) => new
    {
        id,
        name,
        nameFa,
        isConfigured = ready,
        supportsText = ready,
        supportsImage = ready,
        defaultModel = string.IsNullOrWhiteSpace(chatModel) ? fallback : chatModel.Trim()
    };
}
