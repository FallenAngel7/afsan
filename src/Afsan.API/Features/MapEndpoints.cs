using System.Data;
using System.Security.Claims;
using System.Text.Json;
using Afsan.Domain.Entities;
using Afsan.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
namespace Afsan.API.Features;
public sealed record MapWrite(string Title,string MapJson,int Width,int Height,string? Version,Guid? CopyFromMapId = null,Guid? WorldId = null);
public sealed record ExportRequest(string Format,int Resolution,string Grid);
public static class MapEndpoints
{
    internal static object Summary(Map m)=>new {m.Id,m.Title,m.Width,m.Height,m.UpdatedAt,m.WorldId,version=Convert.ToBase64String(m.Version)};
    private static bool Valid(MapWrite r)
    {
        if(string.IsNullOrWhiteSpace(r.Title)||r.Title.Length>240||r.Width<1||r.Height<1||r.Width>8192||r.Height>8192||r.MapJson is null||r.MapJson.Length>4_000_000)return false;
        try{
            using var doc=JsonDocument.Parse(r.MapJson);var root=doc.RootElement;
            if(root.ValueKind!=JsonValueKind.Object||root.GetProperty("schemaVersion").GetInt32()!=1||root.GetProperty("width").GetInt32()!=r.Width||root.GetProperty("height").GetInt32()!=r.Height)return false;
            foreach(var key in new[]{"layers","landmasses","stamps","paths","labels"})if(root.GetProperty(key).ValueKind!=JsonValueKind.Array)return false;
            return true;
        }catch(Exception e) when(e is JsonException or KeyNotFoundException or InvalidOperationException or FormatException){return false;}
    }
    public static void MapEditor(this WebApplication app)
    {
        var api=app.MapGroup("/api").RequireAuthorization();
        api.MapGet("/me",async(ClaimsPrincipal user,AfsanDbContext db,PlanEnforcement plans,CancellationToken ct)=>{
            var id=user.UserId();var account=await db.Users.AsNoTracking().Where(u=>u.Id==id).Select(u=>new{u.Id,u.DisplayName,u.Email}).SingleOrDefaultAsync(ct);
            if (account is null) return Results.Unauthorized();
            var plan = await plans.GetAsync(id, ct);
            return Results.Ok(new { user = account, plan });
        });
        api.MapGet("/maps",async(ClaimsPrincipal user,AfsanDbContext db,CancellationToken ct)=>{
            var id=user.UserId();var maps=await db.Maps.AsNoTracking().Where(m=>m.UserId==id&&!m.IsTemplate).OrderByDescending(m=>m.UpdatedAt).ToListAsync(ct);return Results.Ok(maps.Select(Summary));
        });
        api.MapGet("/maps/{id:guid}",async(Guid id,ClaimsPrincipal user,AfsanDbContext db,CancellationToken ct)=>{
            var uid=user.UserId();var map=await db.Maps.AsNoTracking().SingleOrDefaultAsync(m=>m.Id==id&&m.UserId==uid&&!m.IsTemplate,ct);
            return map is null?Results.NotFound():Results.Ok(new{map.Id,map.Title,map.MapJson,map.Width,map.Height,map.UpdatedAt,map.WorldId,version=Convert.ToBase64String(map.Version)});
        });
        api.MapPost("/maps",async(MapWrite r,ClaimsPrincipal user,AfsanDbContext db,PlanEnforcement plans,CancellationToken ct)=>{
            if(!Valid(r) || r.CopyFromMapId.HasValue && r.WorldId.HasValue)
                return Results.BadRequest(new{message="ساختار نقشه نامعتبر است."});
            var uid=user.UserId();
            return await db.Database.CreateExecutionStrategy().ExecuteAsync(async()=>{
                db.ChangeTracker.Clear();await using var transaction=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
                // Serialize allocations per account, even when the user owns no maps yet.
                await db.Database.ExecuteSqlInterpolatedAsync($"SELECT [Id] FROM [Users] WITH (UPDLOCK,HOLDLOCK) WHERE [Id]={uid}",ct);
                if(!await db.Users.AnyAsync(u=>u.Id==uid,ct))return Results.Unauthorized();
                var plan=await plans.GetAsync(uid,ct);
                if(await db.Maps.CountAsync(m=>m.UserId==uid&&!m.IsTemplate,ct)>=plan.MaxMaps)return Results.Json(new{message="سقف تعداد نقشه‌های طرح شما پر شده است."},statusCode:403);
                Guid? worldId = r.WorldId;
                if (worldId is Guid targetWorldId && !await db.Worlds.AnyAsync(w => w.Id == targetWorldId && w.UserId == uid, ct))
                    return Results.NotFound();
                if (r.CopyFromMapId is Guid sourceId)
                {
                    var source = await db.Maps.AsNoTracking().SingleOrDefaultAsync(m => m.Id == sourceId && m.UserId == uid && !m.IsTemplate, ct);
                    if (source is null) return Results.NotFound();
                    worldId = source.WorldId;
                }
                var now=DateTimeOffset.UtcNow;var map=new Map{Id=Guid.NewGuid(),UserId=uid,WorldId=worldId,Title=r.Title.Trim(),MapJson=r.MapJson,Width=r.Width,Height=r.Height,CreatedAt=now,UpdatedAt=now};
                db.Maps.Add(map);await db.SaveChangesAsync(ct);await transaction.CommitAsync(ct);return Results.Created($"/api/maps/{map.Id}",Summary(map));
            });
        });
        api.MapPut("/maps/{id:guid}",async(Guid id,MapWrite r,ClaimsPrincipal user,AfsanDbContext db,CancellationToken ct)=>{
            if(!Valid(r))return Results.BadRequest(new{message="ساختار نقشه نامعتبر است."});
            var uid=user.UserId();var map=await db.Maps.SingleOrDefaultAsync(m=>m.Id==id&&m.UserId==uid&&!m.IsTemplate,ct);if(map is null)return Results.NotFound();
            if(r.Version!=Convert.ToBase64String(map.Version))return Results.Conflict(new{message="نقشه در نشست دیگری تغییر کرده است؛ دوباره باز کنید."});
            map.Title=r.Title.Trim();map.MapJson=r.MapJson;map.Width=r.Width;map.Height=r.Height;map.UpdatedAt=DateTimeOffset.UtcNow;
            try{await db.SaveChangesAsync(ct);}catch(DbUpdateConcurrencyException){return Results.Conflict(new{message="نقشه در نشست دیگری تغییر کرده است."});}return Results.Ok(Summary(map));
        });
        api.MapDelete("/maps/{id:guid}",async(Guid id,HttpContext context,AfsanDbContext db,IllustrationFiles files,CancellationToken ct)=>{
            var uid=context.User.UserId();
            return await db.Database.CreateExecutionStrategy().ExecuteAsync(async()=>{
                db.ChangeTracker.Clear();await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
                var map=await db.Maps.SingleOrDefaultAsync(m=>m.Id==id&&m.UserId==uid&&!m.IsTemplate,ct);if(map is null)return Results.NotFound();
                if(context.Request.Headers.IfMatch.ToString()!=Convert.ToBase64String(map.Version))return Results.Conflict(new{message="نسخهٔ نقشه تغییر کرده است."});
                if (map.WorldId is { } worldId)
                    await ConnectedLore.RemoveConnections(db, worldId, new(WorldEntityType.Map, id), ct);
                var pictures=await db.MapIllustrations.Where(e=>e.MapId==id&&e.UserId==uid).Select(e=>e.StoredFile).ToListAsync(ct);
                await db.ExportLogs.Where(e=>e.MapId==id&&e.UserId==uid).ExecuteDeleteAsync(ct);
                await db.MapIllustrations.Where(e=>e.MapId==id&&e.UserId==uid).ExecuteDeleteAsync(ct);db.Maps.Remove(map);
                try{await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);}catch(DbUpdateConcurrencyException){return Results.Conflict();}
                foreach(var picture in pictures)files.TryDelete(uid,picture);return Results.NoContent();
            });
        });
        api.MapPost("/maps/{id:guid}/exports/authorize",async(Guid id,ExportRequest r,ClaimsPrincipal user,AfsanDbContext db,PlanEnforcement plans,CancellationToken ct)=>{
            var uid=user.UserId();if(!await db.Maps.AnyAsync(m=>m.Id==id&&m.UserId==uid&&!m.IsTemplate,ct))return Results.NotFound();
            if(!new[]{"PNG","JPG","PDF"}.Contains(r.Format)||!new[]{"none","square","hex"}.Contains(r.Grid)||r.Resolution<256)return Results.BadRequest();
            var plan = await plans.GetAsync(uid, ct);
            if(r.Resolution>plan.MaxResolution||(r.Grid!="none"&&!plan.AllowGrid))return Results.Json(new{message="این خروجی در طرح شما مجاز نیست."},statusCode:403);
            db.ExportLogs.Add(new ExportLog{Id=Guid.NewGuid(),UserId=uid,MapId=id,Format=r.Format,Resolution=r.Resolution,ExportedAt=DateTimeOffset.UtcNow});await db.SaveChangesAsync(ct);
            return Results.Ok(new{maxResolution=plan.MaxResolution,allowGrid=plan.AllowGrid,watermark=plan.Watermark});
        });
    }
}
