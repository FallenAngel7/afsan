using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Afsan.Application.Lore;

namespace Afsan.Infrastructure.Lore;

public sealed class OpenAiCompatibleCompletion(HttpClient http, AiSettings settings) : IAiCompletionService
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public async Task<string> CompleteAsync(IReadOnlyList<AiPromptMessage> messages, CancellationToken cancellationToken)
    {
        if (!Uri.TryCreate(settings.BaseUrl?.Trim().TrimEnd('/'), UriKind.Absolute, out var root) ||
            root.Scheme is not ("https" or "http") || root.Query.Length != 0 || root.Fragment.Length != 0 ||
            root.UserInfo.Length != 0 || string.IsNullOrWhiteSpace(settings.Model) ||
            settings.Temperature is < 0 or > 2 || !double.IsFinite(settings.Temperature) || settings.MaxContextChars <= 0)
            throw new AiCompletionException(503, "دستیار هوش مصنوعی پیکربندی نشده است.");

        using var request = new HttpRequestMessage(HttpMethod.Post, root.AbsoluteUri.TrimEnd('/') + "/chat/completions");
        if (!string.IsNullOrWhiteSpace(settings.ApiKey))
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", settings.ApiKey.Trim());
        request.Content = new ByteArrayContent(JsonSerializer.SerializeToUtf8Bytes(
            new { model = settings.Model.Trim(), temperature = settings.Temperature, messages }, Json));
        request.Content.Headers.ContentType = new MediaTypeHeaderValue("application/json");
        try
        {
            using var response = await http.SendAsync(request, cancellationToken);
            if (!response.IsSuccessStatusCode)
                throw new AiCompletionException(502, "سرویس هوش مصنوعی درخواست را نپذیرفت.");
            var payload = await response.Content.ReadFromJsonAsync<Completion>(cancellationToken: cancellationToken);
            var choice = payload?.Choices?.FirstOrDefault();
            if (choice?.Message?.Content is not { Length: > 0 and <= 128000 } content ||
                string.IsNullOrWhiteSpace(content) || choice.FinishReason is "length" or "content_filter")
                throw InvalidResponse();
            return content;
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            throw new AiCompletionException(504, "زمان انتظار برای پاسخ دستیار به پایان رسید.");
        }
        catch (HttpRequestException)
        {
            throw new AiCompletionException(502, "ارتباط با سرویس هوش مصنوعی برقرار نشد.");
        }
        catch (JsonException) { throw InvalidResponse(); }
    }

    private static AiCompletionException InvalidResponse() => new(502, "پاسخ سرویس هوش مصنوعی قابل خواندن نبود.");
    private sealed record Completion(Choice[]? Choices);
    private sealed record Choice(Message? Message,
        [property: System.Text.Json.Serialization.JsonPropertyName("finish_reason")] string? FinishReason);
    private sealed record Message(string? Content);
}
