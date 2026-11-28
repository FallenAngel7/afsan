using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.Options;

namespace Afsan.API.Features;

public sealed class SceneIllustrator(IHttpClientFactory http, IOptions<AiOptions> options, ILogger<SceneIllustrator> log)
{
    public static (int Width, int Height) SizeFor(string aspectRatio) => aspectRatio switch
    {
        "3:4" => (1024, 1365),
        "1:1" => (1024, 1024),
        _ => (1536, 864)
    };

    public async Task<MadeIllustration> GenerateAsync(string provider, string prompt, string aspectRatio, CancellationToken ct)
    {
        var settings = options.Value;
        if (!IllustrationKinds.Provider(provider) || !settings.Ready(provider))
            throw new IllustrationException("این ارائه‌دهندهٔ تصویر پیکربندی نشده است.");
        var (width, height) = SizeFor(aspectRatio is "16:9" or "3:4" or "1:1" ? aspectRatio : "16:9");
        var bytes = provider switch
        {
            IllustrationKinds.Gemini => await GeminiAsync(settings.Gemini, prompt, width, height, ct),
            IllustrationKinds.Grok => await GrokAsync(settings.Grok, prompt, width, height, ct),
            _ => await OpenAiAsync(settings.OpenAi, prompt, width, height, ct)
        };
        if (!IllustrationImages.TryDescribe(bytes, out var contentType, out var actualWidth, out var actualHeight))
            throw new IllustrationException("نگارهٔ برگشتی قابل خواندن نبود.");
        return new MadeIllustration(bytes, contentType, actualWidth, actualHeight);
    }

    private async Task<byte[]> OpenAiAsync(OpenAiOptions settings, string prompt, int width, int height, CancellationToken ct)
    {
        var payload = new
        {
            model = Model(settings.Model, "gpt-image-2.6-sunburst"),
            prompt,
            quality = Quality(settings.Quality),
            size = IllustrationGeometry.OpenAiSize(width, height),
            output_format = "png",
            background = "opaque",
            n = 1
        };
        using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.openai.com/v1/images/generations");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", settings.ApiKey.Trim());
        request.Content = JsonContent.Create(payload);
        return await ReadAsync("openai", request, body => IllustrationImages.FindOpenAi(body.RootElement), ct);
    }

    private async Task<byte[]> GeminiAsync(GeminiOptions settings, string prompt, int width, int height, CancellationToken ct)
    {
        var model = Model(settings.Model, "gemini-2.5-flash-image");
        var payload = new
        {
            contents = new[]
            {
                new
                {
                    role = "user",
                    parts = new object[] { new { text = prompt } }
                }
            },
            generationConfig = new
            {
                responseModalities = new[] { "TEXT", "IMAGE" },
                imageConfig = new
                {
                    aspectRatio = IllustrationGeometry.GeminiAspect(width, height),
                    imageSize = ImageSize(settings.ImageSize)
                }
            }
        };
        using var request = new HttpRequestMessage(HttpMethod.Post,
            "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent");
        request.Headers.TryAddWithoutValidation("x-goog-api-key", settings.ApiKey.Trim());
        request.Content = JsonContent.Create(payload);
        return await ReadAsync("gemini", request, body => IllustrationImages.FindGenerated(body.RootElement), ct);
    }

    private async Task<byte[]> GrokAsync(GrokOptions settings, string prompt, int width, int height, CancellationToken ct)
    {
        var payload = new
        {
            model = Model(settings.Model, "grok-imagine-image-2.0"),
            prompt,
            aspect_ratio = IllustrationGeometry.GrokAspect(width, height),
            resolution = GrokResolution(settings.Resolution),
            response_format = "b64_json",
            n = 1
        };
        using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.x.ai/v1/images/generations");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", settings.ApiKey.Trim());
        request.Content = JsonContent.Create(payload);
        return await ReadAsync("grok", request, body => IllustrationImages.FindOpenAi(body.RootElement), ct);
    }

    private async Task<byte[]> ReadAsync(string provider, HttpRequestMessage request, Func<JsonDocument, byte[]?> select, CancellationToken ct)
    {
        HttpResponseMessage response;
        try { response = await http.CreateClient(provider).SendAsync(request, ct); }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or IOException)
        {
            log.LogWarning(ex, "Scene illustrator {Provider} unreachable", provider);
            throw new IllustrationException("اتصال به سرویس تصویر برقرار نشد.");
        }
        using (response)
        {
            var body = await response.Content.ReadAsStringAsync(ct);
            if (!response.IsSuccessStatusCode)
            {
                log.LogWarning("Scene illustrator {Provider} status {Status}: {Body}", provider, (int)response.StatusCode,
                    body.Length <= 400 ? body : body[..400]);
                throw new IllustrationException("ساخت تصویر فصل ناموفق بود.");
            }
            try
            {
                using var document = JsonDocument.Parse(body);
                var image = select(document);
                if (image is { Length: > 32 }) return image;
            }
            catch (JsonException)
            {
                log.LogWarning("Scene illustrator {Provider} returned unreadable body", provider);
            }
            throw new IllustrationException("نگاره کامل برنگشت.");
        }
    }

    private static string Model(string configured, string fallback)
    {
        var value = configured?.Trim() ?? "";
        if (value.Length is < 1 or > 80) return fallback;
        foreach (var character in value)
            if (!(char.IsAsciiLetterOrDigit(character) || character is '.' or '_' or '-')) return fallback;
        return value;
    }

    private static string Quality(string value) => value.Trim().ToLowerInvariant() switch
    {
        "low" or "high" or "medium" => value.Trim().ToLowerInvariant(),
        _ => "medium"
    };

    private static string ImageSize(string value) => value.Trim().ToUpperInvariant() switch
    {
        "512" or "1K" or "2K" or "4K" => value.Trim().ToUpperInvariant() == "512" ? "512" : value.Trim().ToUpperInvariant(),
        _ => "1K"
    };

    private static string GrokResolution(string value) => value.Trim().ToLowerInvariant() switch
    {
        "1k" or "2k" => value.Trim().ToLowerInvariant(),
        _ => "2k"
    };
}
