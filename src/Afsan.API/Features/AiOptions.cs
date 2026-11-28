namespace Afsan.API.Features;

public sealed class AiOptions
{
    public int DailyLimit { get; set; } = 8;
    public string StoragePath { get; set; } = "";
    public OpenAiOptions OpenAi { get; set; } = new();
    public GeminiOptions Gemini { get; set; } = new();
    public GrokOptions Grok { get; set; } = new();

    public int EffectiveDailyLimit => DailyLimit is > 0 and <= 100 ? DailyLimit : 8;
    public bool OpenAiReady => !string.IsNullOrWhiteSpace(OpenAi.ApiKey);
    public bool GeminiReady => !string.IsNullOrWhiteSpace(Gemini.ApiKey);
    public bool GrokReady => !string.IsNullOrWhiteSpace(Grok.ApiKey);
    public bool Ready(string provider) => provider switch
    {
        IllustrationKinds.OpenAi => OpenAiReady,
        IllustrationKinds.Gemini => GeminiReady,
        IllustrationKinds.Grok => GrokReady,
        _ => false
    };
}

public sealed class OpenAiOptions
{
    public string ApiKey { get; set; } = "";
    public string Model { get; set; } = "gpt-image-2.6-sunburst";
    public string ChatModel { get; set; } = "gpt-4.1-mini";
    public string Quality { get; set; } = "medium";
}

public sealed class GeminiOptions
{
    public string ApiKey { get; set; } = "";
    public string Model { get; set; } = "gemini-2.5-flash-image";
    public string ChatModel { get; set; } = "gemini-2.0-flash";
    public string ImageSize { get; set; } = "1K";
}

public sealed class GrokOptions
{
    public string ApiKey { get; set; } = "";
    public string Model { get; set; } = "grok-imagine-image-2.0";
    public string ChatModel { get; set; } = "grok-3-mini";
    public string Resolution { get; set; } = "2k";
}
