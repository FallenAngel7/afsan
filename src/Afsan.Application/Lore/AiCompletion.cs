using Afsan.Domain.Entities;

namespace Afsan.Application.Lore;

public interface IAiCompletionService
{
    Task<string> CompleteAsync(IReadOnlyList<AiPromptMessage> messages, CancellationToken cancellationToken);
}

public interface IAiCompletionRouter
{
    Task<string> CompleteAsync(string? providerId, IReadOnlyList<AiPromptMessage> messages, CancellationToken cancellationToken);
}

public sealed record AiPromptMessage(string Role, string Content);

public sealed class AiCompletionException(int statusCode, string message) : Exception(message)
{
    public int StatusCode { get; } = statusCode;
}

public sealed class AiSettings
{
    public string BaseUrl { get; set; } = "";
    public string ApiKey { get; set; } = "";
    public string Model { get; set; } = "";
    public double Temperature { get; set; } = 0.2;
    public int MaxContextChars { get; set; } = 16000;
}

public interface IWorldContextBuilder
{
    Task<WorldCanonContext> BuildAsync(Guid worldId, string query, Chapter? chapter, CancellationToken cancellationToken);
}

public sealed record CanonCitation(WorldEntityType Type, Guid Id, string Name, Guid? ParentId = null);
public sealed record WorldCanonContext(string Text, IReadOnlyList<CanonCitation> Citations);
