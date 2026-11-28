namespace Afsan.Domain.Entities;

public sealed class AiChatMessage
{
    public Guid Id { get; set; }
    public Guid ThreadId { get; set; }
    public string Role { get; set; } = "";
    public string Content { get; set; } = "";
    public string? CitedEntitiesJson { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
}
