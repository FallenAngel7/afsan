using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.Options;

namespace Afsan.API.Features;

public sealed record MadeIllustration(byte[] Bytes, string ContentType, int Width, int Height);

public sealed class IllustrationException(string message) : Exception(message);

public sealed class MapIllustrator(IHttpClientFactory http, IOptions<AiOptions> options, ILogger<MapIllustrator> log)
{
    public async Task<MadeIllustration> CreateAsync(string provider, string prompt, byte[] reference, string referenceType, int mapWidth, int mapHeight, CancellationToken ct)
    {
        var settings = options.Value;
        var bytes = provider switch
        {
            IllustrationKinds.Gemini => await GeminiAsync(settings.Gemini, prompt, reference, referenceType, mapWidth, mapHeight, ct),
            IllustrationKinds.Grok => await GrokAsync(settings.Grok, prompt, reference, referenceType, mapWidth, mapHeight, ct),
            _ => await OpenAiAsync(settings.OpenAi, prompt, reference, referenceType, mapWidth, mapHeight, ct)
        };
        if (!IllustrationImages.TryDescribe(bytes, out var contentType, out var width, out var height))
            throw new IllustrationException("نگارهٔ برگشتی قابل خواندن نبود.");
        return new MadeIllustration(bytes, contentType, width, height);
    }

    private async Task<byte[]> OpenAiAsync(OpenAiOptions settings, string prompt, byte[] reference, string referenceType, int mapWidth, int mapHeight, CancellationToken ct)
    {
        var payload = new
        {
            model = Model(settings.Model, "gpt-image-2.6-sunburst"),
            prompt,
            quality = Quality(settings.Quality),
            size = IllustrationGeometry.OpenAiSize(mapWidth, mapHeight),
            output_format = "png",
            background = "opaque",
            n = 1,
            images = new[] { new { image_url = "data:" + referenceType + ";base64," + Convert.ToBase64String(reference) } }
        };
        using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.openai.com/v1/images/edits");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", settings.ApiKey.Trim());
        request.Content = JsonContent.Create(payload);
        return await ReadAsync("openai", request, body => IllustrationImages.FindOpenAi(body.RootElement), ct);
    }

    private async Task<byte[]> GeminiAsync(GeminiOptions settings, string prompt, byte[] reference, string referenceType, int mapWidth, int mapHeight, CancellationToken ct)
    {
        var model = Model(settings.Model, "gemini-2.5-flash-image");
        var payload = new
        {
            contents = new[]
            {
                new
                {
                    role = "user",
                    parts = new object[]
                    {
                        new { text = prompt },
                        new { inline_data = new { mime_type = referenceType, data = Convert.ToBase64String(reference) } }
                    }
                }
            },
            generationConfig = new
            {
                responseModalities = new[] { "TEXT", "IMAGE" },
                imageConfig = new
                {
                    aspectRatio = IllustrationGeometry.GeminiAspect(mapWidth, mapHeight),
                    imageSize = ImageSize(settings.ImageSize)
                }
            }
        };
        using var request = new HttpRequestMessage(HttpMethod.Post, "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent");
        request.Headers.TryAddWithoutValidation("x-goog-api-key", settings.ApiKey.Trim());
        request.Content = JsonContent.Create(payload);
        return await ReadAsync("gemini", request, body => IllustrationImages.FindGenerated(body.RootElement), ct);
    }

    private async Task<byte[]> GrokAsync(GrokOptions settings, string prompt, byte[] reference, string referenceType, int mapWidth, int mapHeight, CancellationToken ct)
    {
        var payload = new
        {
            model = Model(settings.Model, "grok-imagine-image-2.0"),
            prompt,
            image = new { url = "data:" + referenceType + ";base64," + Convert.ToBase64String(reference), type = "image_url" },
            aspect_ratio = IllustrationGeometry.GrokAspect(mapWidth, mapHeight),
            resolution = GrokResolution(settings.Resolution),
            response_format = "b64_json",
            n = 1
        };
        using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.x.ai/v1/images/edits");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", settings.ApiKey.Trim());
        request.Content = JsonContent.Create(payload);
        return await ReadAsync("grok", request, body => IllustrationImages.FindOpenAi(body.RootElement), ct);
    }

    private async Task<byte[]> ReadAsync(string provider, HttpRequestMessage request, Func<JsonDocument, byte[]?> select, CancellationToken ct)
    {
        HttpResponseMessage response;
        try
        {
            response = await http.CreateClient(provider).SendAsync(request, ct);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or IOException)
        {
            log.LogWarning(ex, "Illustration provider {Provider} could not be reached", provider);
            throw new IllustrationException("اتصال به سرویس تصویر برقرار نشد. اینترنت یا فیلتر را بررسی کنید و دوباره تلاش کنید.");
        }
        using (response)
        {
            var body = await response.Content.ReadAsStringAsync(ct);
            if (!response.IsSuccessStatusCode)
            {
                log.LogWarning("Illustration provider {Provider} returned status {Status}: {Body}", provider, (int)response.StatusCode, Truncate(body));
                throw new IllustrationException(ProviderFailure(provider, response.StatusCode, body));
            }
            try
            {
                using var document = JsonDocument.Parse(body);
                var image = select(document);
                if (image is { Length: > 32 }) return image;
            }
            catch (JsonException)
            {
                log.LogWarning("Illustration provider {Provider} returned an unreadable response", provider);
            }
            throw new IllustrationException("نگاره کامل برنگشت.");
        }
    }

    private static string Truncate(string body) => body.Length <= 400 ? body : body[..400];

    private static string ProviderFailure(string provider, System.Net.HttpStatusCode status, string body)
    {
        var lower = body.ToLowerInvariant();
        if (status is System.Net.HttpStatusCode.Unauthorized or System.Net.HttpStatusCode.Forbidden)
            return provider switch
            {
                "openai" => "کلید OpenAI نامعتبر است. مقدار Ai:OpenAi:ApiKey را در user-secrets یا محیط سرور با یک کلید معتبر عوض کنید.",
                "gemini" => "کلید Gemini پذیرفته نشد. تنظیم سرور را بررسی کنید.",
                "grok" => "کلید Grok پذیرفته نشد. تنظیم سرور را بررسی کنید.",
                _ => "کلید سرویس تصویر پذیرفته نشد. تنظیم سرور را بررسی کنید."
            };
        if (lower.Contains("credit_balance_exhausted", StringComparison.Ordinal)
            || lower.Contains("insufficient_quota", StringComparison.Ordinal)
            || lower.Contains("no credits remaining", StringComparison.Ordinal)
            || lower.Contains("billing", StringComparison.Ordinal) && lower.Contains("quota", StringComparison.Ordinal)
            || lower.Contains("free_tier", StringComparison.Ordinal) && lower.Contains("limit: 0", StringComparison.Ordinal))
            return provider switch
            {
                "openai" => "اعتبار OpenAI تمام شده است. در billing حساب OpenAI اعتبار اضافه کنید.",
                "gemini" => "سهمیهٔ رایگان Gemini برای تصویر صفر است یا صورتحساب فعال نیست. در Google AI Studio صورتحساب/سهمیه را بررسی کنید.",
                _ => "سهمیه یا اعتبار سرویس تصویر تمام شده است."
            };
        if (status == System.Net.HttpStatusCode.TooManyRequests)
            return "سقف یا سهمیهٔ سرویس تصویر پر شده است. چند دقیقه بعد دوباره تلاش کنید.";
        return "ساخت نگاره ناموفق بود.";
    }

    private static string Model(string configured, string fallback)
    {
        var value = configured.Trim();
        if (value.Length is < 1 or > 80) return fallback;
        foreach (var character in value)
            if (!(char.IsAsciiLetterOrDigit(character) || character is '.' or '_' or '-')) return fallback;
        return value;
    }

    private static string Quality(string configured) => configured.Trim().ToLowerInvariant() switch
    {
        "low" or "medium" or "high" or "auto" => configured.Trim().ToLowerInvariant(),
        _ => "high"
    };

    private static string ImageSize(string configured) => configured.Trim().ToUpperInvariant() switch
    {
        "1K" or "2K" or "4K" => configured.Trim().ToUpperInvariant(),
        _ => "2K"
    };

    private static string GrokResolution(string configured) => configured.Trim().ToLowerInvariant() switch
    {
        "1k" or "1.5k" or "2k" => configured.Trim().ToLowerInvariant(),
        _ => "2k"
    };
}

static class IllustrationImages
{
    public const int MaxReferenceBytes = 4_500_000;

    public static bool TryDescribe(byte[] bytes, out string contentType, out int width, out int height)
    {
        if (TryPng(bytes, out width, out height)) { contentType = "image/png"; return true; }
        if (TryJpeg(bytes, out width, out height)) { contentType = "image/jpeg"; return true; }
        contentType = "";
        return false;
    }

    public static byte[]? FindOpenAi(JsonElement root)
    {
        if (!root.TryGetProperty("data", out var data) || data.ValueKind != JsonValueKind.Array) return null;
        foreach (var item in data.EnumerateArray())
            if (item.TryGetProperty("b64_json", out var encoded) && encoded.ValueKind == JsonValueKind.String)
            {
                var bytes = Decode(encoded.GetString());
                if (bytes is { Length: > 32 }) return bytes;
            }
        return null;
    }

    public static byte[]? FindGenerated(JsonElement root)
    {
        if (root.TryGetProperty("output_image", out var output) && ImageData(output) is { Length: > 32 } direct) return direct;
        if (root.TryGetProperty("candidates", out var candidates) && candidates.ValueKind == JsonValueKind.Array)
        {
            foreach (var candidate in candidates.EnumerateArray())
                if (candidate.TryGetProperty("content", out var content) && Scan(content) is { Length: > 32 } image)
                    return image;
        }
        byte[]? last = null;
        if (root.TryGetProperty("steps", out var steps) && steps.ValueKind == JsonValueKind.Array)
        {
            foreach (var step in steps.EnumerateArray())
            {
                var type = step.TryGetProperty("type", out var stepType) && stepType.ValueKind == JsonValueKind.String ? stepType.GetString() : null;
                if (type is "user_input" or "user") continue;
                if (step.TryGetProperty("content", out var content)) last = Scan(content) ?? last;
                if (ImageData(step) is { Length: > 32 } stepImage) last = stepImage;
            }
        }
        return last ?? Scan(root);
    }

    private static byte[]? Decode(string? encoded)
    {
        if (string.IsNullOrWhiteSpace(encoded)) return null;
        try { return Convert.FromBase64String(encoded); }
        catch (FormatException) { return null; }
    }

    private static byte[]? Scan(JsonElement node)
    {
        byte[]? last = null;
        if (node.ValueKind == JsonValueKind.Object)
        {
            if (ImageData(node) is { Length: > 32 } image) last = image;
            foreach (var property in node.EnumerateObject()) last = Scan(property.Value) ?? last;
        }
        else if (node.ValueKind == JsonValueKind.Array)
            foreach (var item in node.EnumerateArray()) last = Scan(item) ?? last;
        return last;
    }

    private static byte[]? ImageData(JsonElement node)
    {
        if (node.ValueKind != JsonValueKind.Object) return null;
        if (node.TryGetProperty("inline_data", out var snake) && snake.ValueKind == JsonValueKind.Object)
            return ImageData(snake);
        if (node.TryGetProperty("inlineData", out var camel) && camel.ValueKind == JsonValueKind.Object)
            return ImageData(camel);
        var type = node.TryGetProperty("type", out var typeValue) && typeValue.ValueKind == JsonValueKind.String ? typeValue.GetString() : null;
        if (type is not null and not "image") return null;
        if ((!node.TryGetProperty("data", out var data) || data.ValueKind != JsonValueKind.String) &&
            (!node.TryGetProperty("b64_json", out data) || data.ValueKind != JsonValueKind.String))
            return null;
        var encoded = data.GetString();
        if (encoded is null || encoded.Length < 1000) return null;
        return Decode(encoded);
    }

    private static bool TryPng(byte[] bytes, out int width, out int height)
    {
        width = height = 0;
        if (bytes.Length < 24 || bytes[0] != 0x89 || bytes[1] != 0x50 || bytes[2] != 0x4E || bytes[3] != 0x47) return false;
        width = ReadBigEndian(bytes, 16);
        height = ReadBigEndian(bytes, 20);
        return Accept(width, height);
    }

    private static bool TryJpeg(byte[] bytes, out int width, out int height)
    {
        width = height = 0;
        if (bytes.Length < 4 || bytes[0] != 0xFF || bytes[1] != 0xD8) return false;
        var index = 2;
        while (index + 8 < bytes.Length)
        {
            if (bytes[index] != 0xFF) return false;
            while (index < bytes.Length && bytes[index] == 0xFF) index++;
            if (index >= bytes.Length) return false;
            var marker = bytes[index++];
            if (marker is 0xD9 or 0xDA) return false;
            if (index + 1 >= bytes.Length) return false;
            var length = (bytes[index] << 8) + bytes[index + 1];
            if (length < 2 || index + length > bytes.Length) return false;
            if (marker is 0xC0 or 0xC1 or 0xC2)
            {
                height = (bytes[index + 3] << 8) + bytes[index + 4];
                width = (bytes[index + 5] << 8) + bytes[index + 6];
                return Accept(width, height);
            }
            index += length;
        }
        return false;
    }

    private static bool Accept(int width, int height) => width is > 0 and <= 16384 && height is > 0 and <= 16384;
    private static int ReadBigEndian(byte[] bytes, int offset) => (bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3];
}
