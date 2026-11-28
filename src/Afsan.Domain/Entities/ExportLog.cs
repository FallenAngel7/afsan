namespace Afsan.Domain.Entities;
public sealed class ExportLog { public Guid Id { get; set; } public Guid UserId { get; set; } public Guid MapId { get; set; } public string Format { get; set; } = "PNG"; public int Resolution { get; set; } public DateTimeOffset ExportedAt { get; set; } }
