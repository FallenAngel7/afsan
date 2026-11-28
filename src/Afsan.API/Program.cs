using System.Security.Claims;
using System.Text;
using System.Threading.RateLimiting;
using Afsan.API.Features;
using Afsan.Application.Lore;
using Afsan.Domain.Entities;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using Afsan.Infrastructure.Persistence;
using Afsan.Infrastructure.Lore;
using Microsoft.EntityFrameworkCore;
using Microsoft.OpenApi.Models;
var builder = WebApplication.CreateBuilder(args);
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<Afsan.API.CanceledRequestHandler>();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(o =>
{
    o.SwaggerDoc("v1", new OpenApiInfo { Title = "Afsan API", Version = "v1" });
    // Nested DTOs like StoryEndpoints.ReorderWrite and CustomEntityEndpoints.ReorderWrite
    // share a short name; default schemaIds collide and break OpenAPI generation.
    o.CustomSchemaIds(type => type.FullName?.Replace("+", ".", StringComparison.Ordinal) ?? type.Name);
    o.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Description = "Paste the accessToken from /api/auth/login (no Bearer prefix needed).",
        Name = "Authorization",
        In = ParameterLocation.Header,
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
    });
    o.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        [new OpenApiSecurityScheme { Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" } }] = [],
    });
});
builder.WebHost.ConfigureKestrel(o=>o.Limits.MaxRequestBodySize=8_000_000);
builder.Services.Configure<AiOptions>(builder.Configuration.GetSection("Ai"));
builder.Services.AddSingleton(builder.Configuration.GetSection("Ai:Completion").Get<AiSettings>() ?? new AiSettings());
builder.Services.AddHttpClient<IAiCompletionService, OpenAiCompatibleCompletion>(client =>
{
    client.Timeout = TimeSpan.FromSeconds(75);
    client.MaxResponseContentBufferSize = 512 * 1024;
}).ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false });
builder.Services.AddScoped<IAiCompletionRouter, ProviderAiCompletion>();
builder.Services.AddScoped<IWorldContextBuilder, WorldContextBuilder>();
builder.Services.Configure<SeedAdminOptions>(builder.Configuration.GetSection("SeedAdmin"));
builder.Services.AddHttpClient("openai", client => client.Timeout = TimeSpan.FromMinutes(3));
builder.Services.AddHttpClient("gemini", client => client.Timeout = TimeSpan.FromMinutes(3));
builder.Services.AddHttpClient("grok", client => client.Timeout = TimeSpan.FromMinutes(3));
builder.Services.AddSingleton<IllustrationFiles>();
builder.Services.AddSingleton<MusicFiles>();
builder.Services.AddSingleton<MapIllustrator>();
builder.Services.AddSingleton<SceneIllustrator>();
builder.Services.AddScoped<IPasswordHasher<User>,PasswordHasher<User>>();
builder.Services.AddScoped<IPasswordHasher<WorldShareLink>,PasswordHasher<WorldShareLink>>();
builder.Services.AddScoped<Tokens>();builder.Services.AddScoped<PlanEnforcement>();
builder.Services.AddAuthorization();
var key = builder.Configuration["Jwt:SigningKey"];
if (string.IsNullOrWhiteSpace(key) || Encoding.UTF8.GetByteCount(key) < 32)
    throw new InvalidOperationException("Set Jwt:SigningKey to at least 32 random bytes through user secrets or environment.");
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(o=>{
    o.MapInboundClaims=false;
    o.TokenValidationParameters=new TokenValidationParameters{ValidateIssuer=true,ValidateAudience=true,ValidateLifetime=true,ValidateIssuerSigningKey=true,
        ValidIssuer=builder.Configuration["Jwt:Issuer"]??"Afsan",ValidAudience=builder.Configuration["Jwt:Audience"]??"Afsan.Editor",IssuerSigningKey=new SymmetricSecurityKey(Encoding.UTF8.GetBytes(key)),ClockSkew=TimeSpan.FromSeconds(15),ValidAlgorithms=[SecurityAlgorithms.HmacSha256],RoleClaimType=System.Security.Claims.ClaimTypes.Role};
});
builder.Services.AddRateLimiter(o=>{
 o.RejectionStatusCode=429;o.AddPolicy("auth",context=>RateLimitPartition.GetFixedWindowLimiter(context.Connection.RemoteIpAddress?.ToString()??"unknown",_=>new FixedWindowRateLimiterOptions{PermitLimit=10,Window=TimeSpan.FromMinutes(1),QueueLimit=0}));
 o.AddPolicy("illustrate",context=>RateLimitPartition.GetFixedWindowLimiter(context.User.FindFirstValue(ClaimTypes.NameIdentifier)??context.User.FindFirstValue("sub")??context.Connection.RemoteIpAddress?.ToString()??"unknown",_=>new FixedWindowRateLimiterOptions{PermitLimit=8,Window=TimeSpan.FromMinutes(10),QueueLimit=0}));
 o.AddPolicy("lore-ai", context => RateLimitPartition.GetConcurrencyLimiter(
     context.User.FindFirstValue(ClaimTypes.NameIdentifier) ?? context.User.FindFirstValue("sub") ??
     context.Connection.RemoteIpAddress?.ToString() ?? "unknown", _ => new ConcurrencyLimiterOptions { PermitLimit = 2, QueueLimit = 0 }));
 o.AddPolicy("reader-unlock", context => RateLimitPartition.GetFixedWindowLimiter(
     context.Connection.RemoteIpAddress?.ToString() ?? "unknown", _ => new FixedWindowRateLimiterOptions
     { PermitLimit = 8, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
 o.AddPolicy("publication-export", context => RateLimitPartition.GetConcurrencyLimiter(
     context.User.FindFirstValue("sub") ?? "unknown", _ => new ConcurrencyLimiterOptions { PermitLimit = 2, QueueLimit = 0 }));
});
builder.Services.AddDbContext<AfsanDbContext>(o => o.UseSqlServer(builder.Configuration.GetConnectionString("Afsan")
    ?? throw new InvalidOperationException("ConnectionStrings:Afsan is required."), sql => sql.EnableRetryOnFailure()));
// Local-only: open CORS so Vite (localhost:5173) can call the API directly if needed.
if (builder.Environment.IsDevelopment())
    builder.Services.AddCors(o => o.AddDefaultPolicy(p => p.WithOrigins("http://localhost:5173", "http://127.0.0.1:5173").AllowAnyHeader().AllowAnyMethod()));
var app = builder.Build();
app.UseExceptionHandler();
// Must sit inside ExceptionHandler so cancelled EF reads never surface as unhandled 500s / Error logs.
app.UseMiddleware<Afsan.API.RequestCancellationMiddleware>();
if (args.Contains("--migrate"))
{
    await using var scope = app.Services.CreateAsyncScope();
    await scope.ServiceProvider.GetRequiredService<AfsanDbContext>().Database.MigrateAsync();
    if (app.Environment.IsDevelopment()) await AdminSeeder.EnsureAsync(scope.ServiceProvider);
    return;
}
if (app.Environment.IsDevelopment())
{
    await AdminSeeder.EnsureAsync(app.Services);
    app.UseSwagger();
    app.UseSwaggerUI();
    app.UseCors();
}
else
{
    app.UseHttpsRedirection();
}
app.UseDefaultFiles();
app.UseStaticFiles();
app.UseAuthentication();app.UseAuthorization();app.UseRateLimiter();
app.MapIdentity();app.MapEditor();app.MapIllustrations();app.MapWorlds();app.MapLore();
app.MapConnectedLore();
app.MapLoreBoards();
app.MapEvents();
app.MapTimelineStats();
app.MapStories();
app.MapChapterArcs();
app.MapCharacterDossier();
app.MapStoryMusic();
app.MapCustomEntities();
app.MapAiProviders();
app.MapAiLore();
app.MapChapterImages();
app.MapCharacterAvatars();
app.MapWorldCalendar();
app.MapShareLinks();
app.MapPublicationExports();
app.MapStoryOverlay();
app.MapGet("/health/live", () => Results.Ok(new { status = "alive" }));
app.MapGet("/health/ready", async (AfsanDbContext db, CancellationToken ct) =>
    await db.Database.CanConnectAsync(ct) ? Results.Ok(new { status = "ready" }) : Results.StatusCode(503));
app.MapGet("/api/templates", async (AfsanDbContext db, CancellationToken ct) =>
    await db.Maps.AsNoTracking().Where(m=>m.IsTemplate).Select(m=>new {m.Id,m.Title,m.Width,m.Height,m.MapJson}).ToListAsync(ct));
app.MapGet("/api/plans", async (AfsanDbContext db, CancellationToken ct) => await db.SubscriptionPlans.AsNoTracking().OrderBy(p=>p.PriceToman).ToListAsync(ct));
app.MapGet("/api/assets", async (AfsanDbContext db, CancellationToken ct) => await db.Assets.AsNoTracking().OrderBy(a=>a.Category).ToListAsync(ct));
app.MapFallbackToFile("/editor", "index.html");
app.MapFallbackToFile("/worlds", "index.html");
app.MapFallbackToFile("/worlds/{worldId:guid}", "index.html");
app.MapFallbackToFile("/worlds/{worldId:guid}/dashboard", "index.html");
app.MapFallbackToFile("/w/{slug}", "index.html");
app.Run();
