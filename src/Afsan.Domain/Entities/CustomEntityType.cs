namespace Afsan.Domain.Entities;

public sealed class CustomEntityType
{
    public Guid Id { get; set; }
    public Guid WorldId { get; set; }
    public string Name { get; set; } = "";
    public string SingularName { get; set; } = "";
    public string Icon { get; set; } = "Shapes";
    public string Color { get; set; } = "#eac183";
    public string? AttributeSchemaJson { get; set; }
    public int SortOrder { get; set; }
    public bool IsActive { get; set; } = true;
}
