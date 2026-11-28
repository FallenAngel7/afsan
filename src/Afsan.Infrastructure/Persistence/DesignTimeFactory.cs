using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
namespace Afsan.Infrastructure.Persistence;
public sealed class DesignTimeFactory : IDesignTimeDbContextFactory<AfsanDbContext>
{
    public AfsanDbContext CreateDbContext(string[] args)
    {
        var connection = Environment.GetEnvironmentVariable("ConnectionStrings__Afsan");
        if (string.IsNullOrWhiteSpace(connection))
        {
            var candidates = new[]
            {
                Path.Combine(Directory.GetCurrentDirectory(), "src", "Afsan.API", "appsettings.json"),
                Path.Combine(Directory.GetCurrentDirectory(), "appsettings.json"),
                Path.Combine(AppContext.BaseDirectory, "appsettings.json")
            };
            var path = candidates.FirstOrDefault(File.Exists)
                ?? throw new InvalidOperationException("Set ConnectionStrings__Afsan or run from the solution/API directory with appsettings.json present.");
            using var settings = JsonDocument.Parse(File.ReadAllText(path));
            connection = settings.RootElement.GetProperty("ConnectionStrings").GetProperty("Afsan").GetString();
        }
        if (string.IsNullOrWhiteSpace(connection))
            throw new InvalidOperationException("ConnectionStrings:Afsan is required.");
        return new AfsanDbContext(new DbContextOptionsBuilder<AfsanDbContext>().UseSqlServer(connection).Options);
    }
}
