namespace Afsan.Domain.Entities;
public sealed class SubscriptionPlan { public Guid Id { get; set; } public string NameFa { get; set; } = ""; public decimal PriceToman { get; set; } public int MaxMaps { get; set; } public int MaxExportResolution { get; set; } public bool AllowCommercialUse { get; set; } public bool AllowGridExport { get; set; } }
