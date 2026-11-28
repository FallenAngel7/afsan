namespace Afsan.Domain.Entities;

public sealed class EntityMention
{
    public Guid Id { get; set; }
    public Guid WorldId { get; set; }
    public WorldEntityType SourceType { get; set; }
    public Guid SourceId { get; set; }
    public WorldEntityType TargetType { get; set; }
    public Guid TargetId { get; set; }
    public string Snippet { get; set; } = "";
}
