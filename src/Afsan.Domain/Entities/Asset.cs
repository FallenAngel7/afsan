namespace Afsan.Domain.Entities;
public sealed class Asset { public Guid Id { get; set; } public Guid PackId { get; set; } public string NameFa { get; set; } = ""; public string Category { get; set; } = ""; public string SvgUrl { get; set; } = ""; public bool IsPremium { get; set; } public double DefaultScale { get; set; } = 1; }
