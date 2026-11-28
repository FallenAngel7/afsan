using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Afsan.Application.Lore;
using Microsoft.Extensions.Options;

namespace Afsan.API.Features;

public sealed class ProviderAiCompletion(
    IAiCompletionService fallback,
    IHttpClientFactory http,
    IOptions<AiOptions> options) : IAiCompletionRouter
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public Task<string> CompleteAsync(string? providerId, IReadOnlyList<AiPromptMessage> messages, CancellationToken cancellationToken)
    {
        var id = providerId?.Trim().ToLowerInvariant();
        if (string.IsNullOrEmpty(id))
            return fallback.CompleteAsync(messages, cancellationToken);
        if (!IllustrationKinds.Provider(id))
            throw new AiCompletionException(400, "ارائه‌دهندهٔ هوش مصنوعی نامعتبر است.");
        var settings = options.Value;
        if (!settings.Ready(id))
            throw new AiCompletionException(503, "این ارائه‌دهنده پیکربندی نشده است.");
        return id switch
        {
            IllustrationKinds.Gemini => GeminiAsync(settings.Gemini, messages, cancellationToken),
            IllustrationKinds.Grok => GrokAsync(settings.Grok, messages, cancellationToken),
            _ => OpenAiAsync(settings.OpenAi, messages, cancellationToken)
        };
    }

    private async Task<string> OpenAiAsync(OpenAiOptions settings, IReadOnlyList<AiPromptMessage> messages, CancellationToken ct)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.openai.com/v1/chat/completions");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", settings.ApiKey.Trim());
        request.Content = JsonContent.Create(new
        {
            model = ChatModel(settings.ChatModel, "gpt-4.1-mini"),
            temperature = 0.2,
            messages = messages.Select(item => new { role = item.Role, content = item.Content })
        }, options: Json);
        return await ReadOpenAiCompatible("openai", request, ct);
    }

    private async Task<string> GrokAsync(GrokOptions settings, IReadOnlyList<AiPromptMessage> messages, CancellationToken ct)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.x.ai/v1/chat/completions");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", settings.ApiKey.Trim());
        request.Content = JsonContent.Create(new
        {
            model = ChatModel(settings.ChatModel, "grok-3-mini"),
            temperature = 0.2,
            messages = messages.Select(item => new { role = item.Role, content = item.Content })
        }, options: Json);
        return await ReadOpenAiCompatible("grok", request, ct);
    }

    private async Task<string> GeminiAsync(GeminiOptions settings, IReadOnlyList<AiPromptMessage> messages, CancellationToken ct)
    {
        var model = ChatModel(settings.ChatModel, "gemini-2.0-flash");
        string? system = null;
        var contents = new List<object>();
        foreach (var message in messages)
        {
            if (message.Role == "system")
            {
                system = string.IsNullOrEmpty(system) ? message.Content : system + "\n" + message.Content;
                continue;
            }
            contents.Add(new
            {
                role = message.Role == "assistant" ? "model" : "user",
                parts = new[] { new { text = message.Content } }
            });
        }
        if (contents.Count == 0)
            throw new AiCompletionException(400, "پیام معتبری برای دستیار ارسال نشد.");

        var payload = system is null
            ? (object)new { contents, generationConfig = new { temperature = 0.2 } }
            : new
            {
                systemInstruction = new { parts = new[] { new { text = system } } },
                contents,
                generationConfig = new { temperature = 0.2 }
            };

        using var request = new HttpRequestMessage(HttpMethod.Post,
            "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent");
        request.Headers.TryAddWithoutValidation("x-goog-api-key", settings.ApiKey.Trim());
        request.Content = JsonContent.Create(payload, options: Json);
        try
        {
            using var response = await http.CreateClient("gemini").SendAsync(request, ct);
            var body = await response.Content.ReadAsStringAsync(ct);
            if (!response.IsSuccessStatusCode)
                throw new AiCompletionException(502, "سرویس هوش مصنوعی درخواست را نپذیرفت.");
            using var document = JsonDocument.Parse(body);
            if (!document.RootElement.TryGetProperty("candidates", out var candidates) ||
                candidates.GetArrayLength() == 0)
                throw InvalidResponse();
            var parts = candidates[0].GetProperty("content").GetProperty("parts");
            var text = new StringBuilder();
            foreach (var part in parts.EnumerateArray())
                if (part.TryGetProperty("text", out var value))
                    text.Append(value.GetString());
            var content = text.ToString().Trim();
            if (content.Length is < 1 or > 128000) throw InvalidResponse();
            return content;
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            throw new AiCompletionException(504, "زمان انتظار برای پاسخ دستیار به پایان رسید.");
        }
        catch (HttpRequestException)
        {
            throw new AiCompletionException(502, "ارتباط با سرویس هوش مصنوعی برقرار نشد.");
        }
        catch (JsonException) { throw InvalidResponse(); }
    }

    private async Task<string> ReadOpenAiCompatible(string clientName, HttpRequestMessage request, CancellationToken ct)
    {
        try
        {
            using var response = await http.CreateClient(clientName).SendAsync(request, ct);
            if (!response.IsSuccessStatusCode)
                throw new AiCompletionException(502, "سرویس هوش مصنوعی درخواست را نپذیرفت.");
            using var document = JsonDocument.Parse(await response.Content.ReadAsStringAsync(ct));
            if (!document.RootElement.TryGetProperty("choices", out var choices) || choices.GetArrayLength() == 0)
                throw InvalidResponse();
            var choice = choices[0];
            var content = choice.GetProperty("message").GetProperty("content").GetString()?.Trim();
            var finish = choice.TryGetProperty("finish_reason", out var reason) ? reason.GetString() : null;
            if (content is not { Length: > 0 and <= 128000 } || finish is "length" or "content_filter")
                throw InvalidResponse();
            return content;
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            throw new AiCompletionException(504, "زمان انتظار برای پاسخ دستیار به پایان رسید.");
        }
        catch (HttpRequestException)
        {
            throw new AiCompletionException(502, "ارتباط با سرویس هوش مصنوعی برقرار نشد.");
        }
        catch (JsonException) { throw InvalidResponse(); }
    }

    private static string ChatModel(string configured, string fallback)
    {
        var value = configured?.Trim() ?? "";
        if (value.Length is < 1 or > 80) return fallback;
        foreach (var character in value)
            if (!(char.IsAsciiLetterOrDigit(character) || character is '.' or '_' or '-')) return fallback;
        return value;
    }

    private static AiCompletionException InvalidResponse() =>
        new(502, "پاسخ سرویس هوش مصنوعی قابل خواندن نبود.");
}
