namespace Afsan.Application.Plans;
public sealed record PlanAccess(Guid Id, string NameFa, int MaxMaps, int MaxResolution, bool AllowGrid, bool AllowCommercialUse, bool Watermark);
