using Afsan.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
namespace Afsan.Infrastructure.Persistence;
public sealed class AfsanDbContext(DbContextOptions<AfsanDbContext> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();
    public DbSet<SubscriptionPlan> SubscriptionPlans => Set<SubscriptionPlan>();
    public DbSet<UserSubscription> UserSubscriptions => Set<UserSubscription>();
    public DbSet<Map> Maps => Set<Map>();
    public DbSet<World> Worlds => Set<World>();
    public DbSet<Place> Places => Set<Place>();
    public DbSet<PlaceMapLink> PlaceMapLinks => Set<PlaceMapLink>();
    public DbSet<Character> Characters => Set<Character>();
    public DbSet<Faction> Factions => Set<Faction>();
    public DbSet<FactionMembership> FactionMemberships => Set<FactionMembership>();
    public DbSet<EntityRelation> EntityRelations => Set<EntityRelation>();
    public DbSet<EntityMention> EntityMentions => Set<EntityMention>();
    public DbSet<LoreBoard> LoreBoards => Set<LoreBoard>();
    public DbSet<LoreBoardNode> LoreBoardNodes => Set<LoreBoardNode>();
    public DbSet<LoreBoardEdge> LoreBoardEdges => Set<LoreBoardEdge>();
    public DbSet<WorldEvent> WorldEvents => Set<WorldEvent>();
    public DbSet<WorldCalendar> WorldCalendars => Set<WorldCalendar>();
    public DbSet<WorldShareLink> WorldShareLinks => Set<WorldShareLink>();
    public DbSet<WorldEventParticipant> WorldEventParticipants => Set<WorldEventParticipant>();
    public DbSet<Story> Stories => Set<Story>();
    public DbSet<Chapter> Chapters => Set<Chapter>();
    public DbSet<ChapterImage> ChapterImages => Set<ChapterImage>();
    public DbSet<CharacterAvatar> CharacterAvatars => Set<CharacterAvatar>();
    public DbSet<ChapterSummary> ChapterSummaries => Set<ChapterSummary>();
    public DbSet<ChapterCharacterArc> ChapterCharacterArcs => Set<ChapterCharacterArc>();
    public DbSet<AiChatThread> AiChatThreads => Set<AiChatThread>();
    public DbSet<AiChatMessage> AiChatMessages => Set<AiChatMessage>();
    public DbSet<ContinuityIssue> ContinuityIssues => Set<ContinuityIssue>();
    public DbSet<CustomEntityType> CustomEntityTypes => Set<CustomEntityType>();
    public DbSet<CustomEntity> CustomEntities => Set<CustomEntity>();
    public DbSet<WritingLog> WritingLogs => Set<WritingLog>();
    public DbSet<WritingSprintSession> WritingSprintSessions => Set<WritingSprintSession>();
    public DbSet<WorldMusicTrack> WorldMusicTracks => Set<WorldMusicTrack>();
    public DbSet<StoryMusicTrack> StoryMusicTracks => Set<StoryMusicTrack>();
    public DbSet<MapRoute> MapRoutes => Set<MapRoute>();
    public DbSet<MapStoryPin> MapStoryPins => Set<MapStoryPin>();
    public DbSet<AssetPack> AssetPacks => Set<AssetPack>();

    public DbSet<Asset> Assets => Set<Asset>();
    public DbSet<ExportLog> ExportLogs => Set<ExportLog>();
    public DbSet<MapIllustration> MapIllustrations => Set<MapIllustration>();
    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<User>(e => {
            e.Property(x=>x.Email).HasMaxLength(320); e.Property(x=>x.Phone).HasMaxLength(32);
            e.Property(x=>x.DisplayName).HasMaxLength(160); e.Property(x=>x.PasswordHash).HasMaxLength(1024); e.Property(x=>x.Role).HasMaxLength(32);
            e.HasIndex(x=>x.Email).IsUnique().HasFilter("[Email] IS NOT NULL"); e.HasIndex(x=>x.Phone).IsUnique().HasFilter("[Phone] IS NOT NULL");
            e.ToTable(t=>t.HasCheckConstraint("CK_Users_Contact", "[Email] IS NOT NULL OR [Phone] IS NOT NULL"));
        });
        b.Entity<SubscriptionPlan>(e=> {
            e.Property(x=>x.NameFa).HasMaxLength(100); e.Property(x=>x.PriceToman).HasPrecision(18,0);
            e.ToTable(t=>t.HasCheckConstraint("CK_Plans_Limits", "[PriceToman] >= 0 AND [MaxMaps] > 0 AND [MaxExportResolution] > 0"));
        });
        b.Entity<UserSubscription>(e=> {
            e.Property(x=>x.Status).HasMaxLength(24); e.HasOne<User>().WithMany().HasForeignKey(x=>x.UserId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<SubscriptionPlan>().WithMany().HasForeignKey(x=>x.PlanId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(x=>new { x.UserId,x.Status,x.EndsAt });
            e.ToTable(t=> { t.HasCheckConstraint("CK_Subscriptions_Dates", "[EndsAt] > [StartsAt]"); t.HasCheckConstraint("CK_Subscriptions_Status", "[Status] IN ('Active','Expired','Cancelled','Pending')"); });
        });
        b.Entity<Map>(e=> {
            e.Property(x=>x.Version).IsRowVersion();
            e.Property(x=>x.Title).HasMaxLength(240); e.Property(x=>x.MapJson).HasColumnType("nvarchar(max)"); e.Property(x=>x.ThumbnailUrl).HasMaxLength(2048);
            e.HasOne<User>().WithMany().HasForeignKey(x=>x.UserId).OnDelete(DeleteBehavior.Restrict); e.HasIndex(x=>new {x.UserId,x.UpdatedAt}); e.HasIndex(x=>x.IsTemplate);
            e.HasOne<World>().WithMany().HasForeignKey(x => x.WorldId).OnDelete(DeleteBehavior.Restrict);
            e.ToTable(t=> { t.HasCheckConstraint("CK_Maps_Json", "ISJSON([MapJson]) = 1"); t.HasCheckConstraint("CK_Maps_Dimensions", "[Width] > 0 AND [Height] > 0"); t.HasCheckConstraint("CK_Maps_Owner", "[IsTemplate] = 1 OR [UserId] IS NOT NULL"); });
        });
        b.Entity<World>(e =>
        {
            e.Property(x => x.Name).HasMaxLength(160);
            e.Property(x => x.DefaultArtStyle).HasMaxLength(64);
            e.Property(x => x.Version).IsRowVersion();
            e.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
        });
        b.Entity<CharacterAvatar>(e =>
        {
            e.Property(x => x.StoredFile).HasMaxLength(64);
            e.Property(x => x.Prompt).HasMaxLength(2000);
            e.Property(x => x.Style).HasMaxLength(64);
            e.Property(x => x.Label).HasMaxLength(80);
            e.Property(x => x.Source).HasMaxLength(16);
            e.HasIndex(x => new { x.CharacterId, x.CreatedAt });
            e.HasIndex(x => new { x.WorldId, x.CreatedAt });
            e.HasOne(x => x.Character).WithMany().HasForeignKey(x => x.CharacterId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<World>().WithMany().HasForeignKey(x => x.WorldId).OnDelete(DeleteBehavior.Restrict);
            e.ToTable(t => t.HasCheckConstraint("CK_CharacterAvatars_Source",
                "[Source] IN ('generated','uploaded','cropped')"));
        });
        b.Entity<Place>(e =>
        {
            ConfigureLore(e);
            e.Property(x => x.Name).HasMaxLength(160);
            e.Property(x => x.Kind).HasMaxLength(16);
            e.Property(x => x.Notes).HasMaxLength(16000);
            e.Property(x => x.Version).IsRowVersion();
            e.HasOne<World>().WithMany().HasForeignKey(x => x.WorldId).OnDelete(DeleteBehavior.Restrict);
        });
        b.Entity<PlaceMapLink>(e =>
        {
            e.Property(x => x.FeatureKind).HasMaxLength(8);
            e.Property(x => x.FeatureId).HasMaxLength(240).UseCollation("Latin1_General_100_BIN2");
            e.HasIndex(x => new { x.MapId, x.FeatureKind, x.FeatureId }).IsUnique();
            e.HasOne(x => x.Map).WithMany().HasForeignKey(x => x.MapId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<Place>().WithMany().HasForeignKey(x => x.PlaceId).OnDelete(DeleteBehavior.Cascade);
        });
        b.Entity<Character>(e =>
        {
            ConfigureLore(e);
            e.Property(x => x.Subtitle).HasMaxLength(500);
            e.Property(x => x.Name).HasMaxLength(160);
            e.Property(x => x.Notes).HasMaxLength(16000);
            e.Property(x => x.Version).IsRowVersion();
            e.Property(x => x.Status).HasMaxLength(20).HasDefaultValue("Alive");
            e.Property(x => x.Tier).HasMaxLength(20).HasDefaultValue("Supporting");
            e.Property(x => x.IsArchived).HasDefaultValue(false);
            e.Property(x => x.VoiceJson).HasColumnType("nvarchar(max)");
            e.Property(x => x.TraitsJson).HasColumnType("nvarchar(max)");
            e.Property(x => x.PublicMask).HasMaxLength(2000);
            e.Property(x => x.HiddenTruth).HasMaxLength(2000);
            e.Property(x => x.ContinuityNote).HasMaxLength(2000);
            e.HasIndex(x => new { x.WorldId, x.Name });
            e.HasIndex(x => new { x.WorldId, x.IsArchived });
            e.HasOne<World>().WithMany().HasForeignKey(x => x.WorldId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.HomePlace).WithMany().HasForeignKey(x => x.HomePlaceId).OnDelete(DeleteBehavior.SetNull);
            e.ToTable(t =>
            {
                t.HasCheckConstraint("CK_Characters_Status",
                    "[Status] IN ('Alive','Deceased','Missing','Unknown','Retired')");
                t.HasCheckConstraint("CK_Characters_Tier",
                    "[Tier] IN ('Main','Supporting','Minor','Historical')");
            });
        });
        b.Entity<Faction>(e =>
        {
            ConfigureLore(e);
            e.Property(x => x.Subtitle).HasMaxLength(500);
            e.Property(x => x.Name).HasMaxLength(160);
            e.Property(x => x.Notes).HasMaxLength(16000);
            e.Property(x => x.Version).IsRowVersion();
            e.HasIndex(x => new { x.WorldId, x.Name });
            e.HasOne<World>().WithMany().HasForeignKey(x => x.WorldId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.BasePlace).WithMany().HasForeignKey(x => x.BasePlaceId).OnDelete(DeleteBehavior.SetNull);
        });
        b.Entity<FactionMembership>(e =>
        {
            e.HasKey(x => new { x.CharacterId, x.FactionId });
            e.Property(x => x.Role).HasMaxLength(160);
            e.HasOne(x => x.Character).WithMany().HasForeignKey(x => x.CharacterId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Faction).WithMany().HasForeignKey(x => x.FactionId).OnDelete(DeleteBehavior.Restrict);
        });
        b.Entity<EntityRelation>(e =>
        {
            e.Property(x => x.RelationType).HasMaxLength(40);
            e.Property(x => x.Label).HasMaxLength(160);
            e.Property(x => x.Notes).HasMaxLength(2000);
            e.Property(x => x.StylePreset).HasMaxLength(32);
            e.Property(x => x.Color).HasMaxLength(32);
            e.HasIndex(x => new { x.WorldId, x.SourceType, x.SourceId });
            e.HasIndex(x => new { x.WorldId, x.TargetType, x.TargetId });
            e.HasOne<World>().WithMany().HasForeignKey(x => x.WorldId).OnDelete(DeleteBehavior.Restrict);
        });
        b.Entity<EntityMention>(e =>
        {
            e.Property(x => x.Snippet).HasMaxLength(128);
            e.HasIndex(x => new { x.WorldId, x.SourceType, x.SourceId });
            e.HasIndex(x => new { x.WorldId, x.TargetType, x.TargetId });
            e.HasIndex(x => new { x.WorldId, x.SourceType, x.SourceId, x.TargetType, x.TargetId }).IsUnique();
            e.HasOne<World>().WithMany().HasForeignKey(x => x.WorldId).OnDelete(DeleteBehavior.Restrict);
        });
        b.Entity<LoreBoard>(e =>
        {
            e.Property(x => x.Title).HasMaxLength(200);
            e.Property(x => x.Description).HasMaxLength(500);
            e.Property(x => x.ViewportJson).HasColumnType("nvarchar(max)");
            e.Property(x => x.BookmarksJson).HasColumnType("nvarchar(max)");
            e.Property(x => x.TemplateType).HasMaxLength(32);
            e.HasIndex(x => x.WorldId);
            e.HasIndex(x => x.WorldId, "IX_LoreBoards_ActiveDefault").IsUnique().HasFilter("[IsActive] = 1 AND [IsDefault] = 1");
            e.HasOne<World>().WithMany().HasForeignKey(x => x.WorldId).OnDelete(DeleteBehavior.Restrict);
            e.ToTable(t =>
            {
                t.HasCheckConstraint("CK_LoreBoards_Viewport", "[ViewportJson] IS NULL OR ISJSON([ViewportJson]) = 1");
                t.HasCheckConstraint("CK_LoreBoards_Bookmarks", "[BookmarksJson] IS NULL OR ISJSON([BookmarksJson]) = 1");
            });
        });
        b.Entity<LoreBoardNode>(e =>
        {
            e.Property(x => x.Color).HasMaxLength(32);
            e.Property(x => x.Text).HasColumnType("nvarchar(max)");
            e.Property(x => x.DisplayMode).HasMaxLength(16).HasDefaultValue("standard");
            e.Property(x => x.MediaUrl).HasMaxLength(500);
            e.Property(x => x.ConfigJson).HasColumnType("nvarchar(max)");
            e.HasIndex(x => new { x.BoardId, x.EntityType, x.EntityId }).IsUnique()
                .HasFilter("[IsActive] = 1 AND [EntityType] IS NOT NULL AND [EntityId] IS NOT NULL");
            e.HasIndex(x => new { x.BoardId, x.IsActive });
            e.HasIndex(x => x.ParentFrameId);
            e.HasIndex(x => x.TargetBoardId);
            e.HasOne<LoreBoard>().WithMany().HasForeignKey(x => x.BoardId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<LoreBoardNode>().WithMany().HasForeignKey(x => x.ParentFrameId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<LoreBoard>().WithMany().HasForeignKey(x => x.TargetBoardId).OnDelete(DeleteBehavior.Restrict)
                .IsRequired(false);
            e.ToTable(t =>
            {
                t.HasCheckConstraint("CK_LoreBoardNodes_Kind",
                    "([NodeKind] = 1 AND [EntityType] IS NOT NULL AND [EntityType] IN (1, 2, 3, 4, 5, 6, 8) AND [EntityId] IS NOT NULL AND [TargetBoardId] IS NULL AND [MediaUrl] IS NULL) OR " +
                    "([NodeKind] = 2 AND [EntityType] IS NULL AND [EntityId] IS NULL AND [TargetBoardId] IS NULL AND [BoundEntityType] IS NULL AND [BoundEntityId] IS NULL AND [MediaUrl] IS NULL) OR " +
                    "([NodeKind] = 3 AND [EntityType] IS NULL AND [EntityId] IS NULL AND [TargetBoardId] IS NULL AND [MediaUrl] IS NULL AND " +
                    "(([BoundEntityType] IS NULL AND [BoundEntityId] IS NULL) OR ([BoundEntityType] IN (1, 3) AND [BoundEntityId] IS NOT NULL))) OR " +
                    "([NodeKind] = 4 AND [EntityType] IS NULL AND [EntityId] IS NULL AND [TargetBoardId] IS NOT NULL AND [BoundEntityType] IS NULL AND [BoundEntityId] IS NULL AND [MediaUrl] IS NULL) OR " +
                    "([NodeKind] = 5 AND [EntityType] IS NULL AND [EntityId] IS NULL AND [TargetBoardId] IS NULL AND [BoundEntityType] IS NULL AND [BoundEntityId] IS NULL AND [MediaUrl] IS NOT NULL) OR " +
                    "([NodeKind] = 6 AND [EntityType] IS NULL AND [EntityId] IS NULL AND [TargetBoardId] IS NULL AND [BoundEntityType] IS NULL AND [BoundEntityId] IS NULL AND [MediaUrl] IS NULL AND [ConfigJson] IS NOT NULL AND ISJSON([ConfigJson]) = 1)");
                t.HasCheckConstraint("CK_LoreBoardNodes_DisplayMode",
                    "[DisplayMode] IN (N'compact', N'standard', N'expanded')");
                t.HasCheckConstraint("CK_LoreBoardNodes_Config",
                    "[ConfigJson] IS NULL OR ISJSON([ConfigJson]) = 1");
            });
        });
        b.Entity<LoreBoardEdge>(e =>
        {
            e.Property(x => x.Label).HasMaxLength(200);
            e.Property(x => x.Color).HasMaxLength(32);
            e.Property(x => x.StrokeStyle).HasMaxLength(16).HasDefaultValue("dashed");
            e.HasIndex(x => new { x.BoardId, x.IsActive });
            e.HasIndex(x => x.SourceNodeId);
            e.HasIndex(x => x.TargetNodeId);
            e.HasOne<LoreBoard>().WithMany().HasForeignKey(x => x.BoardId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<LoreBoardNode>().WithMany().HasForeignKey(x => x.SourceNodeId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<LoreBoardNode>().WithMany().HasForeignKey(x => x.TargetNodeId).OnDelete(DeleteBehavior.Restrict);
            e.ToTable(t => t.HasCheckConstraint("CK_LoreBoardEdges_Stroke",
                "[StrokeStyle] IN (N'dashed', N'dotted', N'solid')"));
        });
        b.Entity<CustomEntityType>(e =>
        {
            e.Property(x => x.Name).HasMaxLength(100);
            e.Property(x => x.SingularName).HasMaxLength(100);
            e.Property(x => x.Icon).HasMaxLength(64);
            e.Property(x => x.Color).HasMaxLength(32);
            e.Property(x => x.AttributeSchemaJson).HasColumnType("nvarchar(max)");
            e.HasIndex(x => new { x.WorldId, x.SortOrder });
            e.HasIndex(x => new { x.WorldId, x.IsActive });
            e.HasOne<World>().WithMany().HasForeignKey(x => x.WorldId).OnDelete(DeleteBehavior.Restrict);
        });
        b.Entity<CustomEntity>(e =>
        {
            ConfigureLore(e);
            e.Property(x => x.Name).HasMaxLength(200);
            e.Property(x => x.Subtitle).HasMaxLength(200);
            e.Property(x => x.Notes).HasMaxLength(16000);
            e.Property(x => x.Version).IsRowVersion();
            e.HasIndex(x => new { x.WorldId, x.CustomEntityTypeId });
            e.HasIndex(x => new { x.WorldId, x.IsActive });
            e.HasOne<World>().WithMany().HasForeignKey(x => x.WorldId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.CustomEntityType).WithMany().HasForeignKey(x => x.CustomEntityTypeId)
                .OnDelete(DeleteBehavior.Restrict);
        });
        b.Entity<WritingLog>(e =>
        {
            e.HasIndex(x => new { x.WorldId, x.Date }).IsUnique();
            e.HasOne<World>().WithMany().HasForeignKey(x => x.WorldId).OnDelete(DeleteBehavior.Restrict);
        });
        b.Entity<WritingSprintSession>(e =>
        {
            e.HasIndex(x => new { x.WorldId, x.StartedAtUtc });
            e.HasIndex(x => new { x.WorldId, x.IsActive });
            e.HasOne<World>().WithMany().HasForeignKey(x => x.WorldId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Story>().WithMany().HasForeignKey(x => x.StoryId).OnDelete(DeleteBehavior.SetNull);
            e.HasOne<Chapter>().WithMany().HasForeignKey(x => x.ChapterId).OnDelete(DeleteBehavior.SetNull);
            e.ToTable(t => t.HasCheckConstraint("CK_WritingSprintSessions_Minutes",
                "[FocusMinutes] >= 0 AND [TargetMinutes] > 0 AND [WordsWritten] >= 0"));
        });
        b.Entity<WorldCalendar>(e =>
        {
            e.Property(x => x.Name).HasMaxLength(150);
            e.Property(x => x.ErasJson).HasColumnType("nvarchar(max)");
            e.Property(x => x.MonthsJson).HasColumnType("nvarchar(max)");
            e.Property(x => x.WeekdaysJson).HasColumnType("nvarchar(max)");
            e.HasIndex(x => x.WorldId).IsUnique();
            e.HasOne<World>().WithMany().HasForeignKey(x => x.WorldId).OnDelete(DeleteBehavior.Restrict);
            e.ToTable(t => t.HasCheckConstraint("CK_WorldCalendars_Json",
                "ISJSON([ErasJson]) = 1 AND ISJSON([MonthsJson]) = 1 AND ([WeekdaysJson] IS NULL OR ISJSON([WeekdaysJson]) = 1) AND [DaysPerWeek] > 0"));
        });
        b.Entity<WorldShareLink>(e =>
        {
            e.Property(x => x.Slug).HasMaxLength(100);
            e.Property(x => x.Title).HasMaxLength(200);
            e.Property(x => x.AccessMode).HasMaxLength(16);
            e.Property(x => x.PasswordHash).HasMaxLength(256);
            e.Property(x => x.AllowedSectionsJson).HasColumnType("nvarchar(max)");
            e.HasIndex(x => x.Slug).IsUnique();
            e.HasIndex(x => new { x.WorldId, x.IsActive });
            e.HasOne<World>().WithMany().HasForeignKey(x => x.WorldId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Story>().WithMany().HasForeignKey(x => x.MaxStoryId).OnDelete(DeleteBehavior.Restrict);
            e.ToTable(t =>
            {
                t.HasCheckConstraint("CK_WorldShareLinks_Access", "([AccessMode] = 'public' AND [PasswordHash] IS NULL) OR ([AccessMode] = 'password' AND [PasswordHash] IS NOT NULL)");
                t.HasCheckConstraint("CK_WorldShareLinks_Cutoff", "[MaxChapterOrder] IS NULL OR ([MaxStoryId] IS NOT NULL AND [MaxChapterOrder] >= 0)");
                t.HasCheckConstraint("CK_WorldShareLinks_Sections", "ISJSON([AllowedSectionsJson]) = 1");
            });
        });
        b.Entity<WorldEvent>(e =>
        {
            e.Property(x => x.Title).HasMaxLength(200);
            e.Property(x => x.Summary).HasMaxLength(500);
            e.Property(x => x.ContentJson).HasColumnType("nvarchar(max)");
            e.Property(x => x.Era).HasMaxLength(100);
            e.Property(x => x.DateLabel).HasMaxLength(100);
            e.Property(x => x.Category).HasMaxLength(50);
            e.Property(x => x.Color).HasMaxLength(32);
            e.Property(x => x.Version).IsRowVersion();
            e.HasIndex(x => new { x.WorldId, x.SortOrder });
            e.HasIndex(x => new { x.WorldId, x.PlaceId });
            e.HasIndex(x => new { x.WorldId, x.IsActive });
            e.HasOne<World>().WithMany().HasForeignKey(x => x.WorldId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.Place).WithMany().HasForeignKey(x => x.PlaceId).OnDelete(DeleteBehavior.SetNull);
            e.ToTable(t =>
            {
                t.HasCheckConstraint("CK_WorldEvents_Category",
                    "[Category] IS NULL OR [Category] IN ('battle','political','personal','myth','other')");
                t.HasCheckConstraint("CK_WorldEvents_CalendarDate",
                    "([CalendarEraId] IS NULL AND [CalendarYear] IS NULL AND [CalendarMonth] IS NULL AND [CalendarDay] IS NULL) OR " +
                    "([CalendarEraId] IS NOT NULL AND [CalendarYear] IS NOT NULL AND [CalendarMonth] IS NOT NULL AND [CalendarDay] IS NOT NULL " +
                    "AND [CalendarYear] > 0 AND [CalendarMonth] > 0 AND [CalendarDay] > 0)");
            });
        });
        b.Entity<WorldEventParticipant>(e =>
        {
            e.Property(x => x.Role).HasMaxLength(100);
            e.HasIndex(x => new { x.EventId, x.EntityType, x.EntityId }).IsUnique()
                .HasFilter("[IsActive] = 1");
            e.HasIndex(x => new { x.EntityType, x.EntityId });
            e.HasOne<WorldEvent>().WithMany().HasForeignKey(x => x.EventId).OnDelete(DeleteBehavior.Restrict);
            e.ToTable(t => t.HasCheckConstraint("CK_WorldEventParticipants_Type",
                "[EntityType] IN (2, 3)"));
        });
        b.Entity<Story>(e =>
        {
            e.Property(x => x.Title).HasMaxLength(200);
            e.Property(x => x.Synopsis).HasMaxLength(1000);
            e.Property(x => x.CoverUrl).HasMaxLength(500);
            e.Property(x => x.Status).HasMaxLength(32);
            e.Property(x => x.Version).IsRowVersion();
            e.HasIndex(x => new { x.WorldId, x.IsActive });
            e.HasOne<World>().WithMany().HasForeignKey(x => x.WorldId).OnDelete(DeleteBehavior.Restrict);
            e.ToTable(t => t.HasCheckConstraint("CK_Stories_Status",
                "[Status] IN ('draft','in_progress','completed')"));
        });
        b.Entity<Chapter>(e =>
        {
            e.Property(x => x.Title).HasMaxLength(200);
            e.Property(x => x.Summary).HasMaxLength(500);
            e.Property(x => x.ContentJson).HasColumnType("nvarchar(max)");
            e.Property(x => x.Status).HasMaxLength(32);
            e.Property(x => x.Version).IsRowVersion();
            e.HasIndex(x => new { x.StoryId, x.OrderIndex });
            e.HasIndex(x => new { x.WorldId, x.IsActive });
            e.HasOne(x => x.Story).WithMany().HasForeignKey(x => x.StoryId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<World>().WithMany().HasForeignKey(x => x.WorldId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.PovCharacter).WithMany().HasForeignKey(x => x.PovCharacterId).OnDelete(DeleteBehavior.SetNull);
            e.HasOne(x => x.Place).WithMany().HasForeignKey(x => x.PlaceId).OnDelete(DeleteBehavior.SetNull);
            e.HasOne(x => x.TimelineEvent).WithMany().HasForeignKey(x => x.TimelineEventId).OnDelete(DeleteBehavior.SetNull);
            e.ToTable(t => t.HasCheckConstraint("CK_Chapters_Status",
                "[Status] IN ('outline','draft','revised','final')"));
        });
        b.Entity<ChapterImage>(e =>
        {
            e.Property(x => x.ImageUrl).HasMaxLength(500);
            e.Property(x => x.StoredFile).HasMaxLength(64);
            e.Property(x => x.PromptUsed).HasMaxLength(4000);
            e.Property(x => x.Style).HasMaxLength(64);
            e.Property(x => x.AspectRatio).HasMaxLength(16);
            e.HasIndex(x => new { x.ChapterId, x.IsActive });
            e.HasIndex(x => new { x.ChapterId, x.IsCover })
                .IsUnique()
                .HasFilter("[IsActive] = 1 AND [IsCover] = 1");
            e.HasOne(x => x.Chapter).WithMany().HasForeignKey(x => x.ChapterId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<World>().WithMany().HasForeignKey(x => x.WorldId).OnDelete(DeleteBehavior.Restrict);
            e.ToTable(t => t.HasCheckConstraint("CK_ChapterImages_Aspect",
                "[AspectRatio] IN ('16:9','3:4','1:1')"));
        });
        b.Entity<ChapterSummary>(e =>
        {
            e.Property(x => x.Logline).HasMaxLength(500);
            e.Property(x => x.KeyBeatsJson).HasColumnType("nvarchar(max)");
            e.Property(x => x.CharacterArcsJson).HasColumnType("nvarchar(max)");
            e.Property(x => x.OpenThreadsJson).HasColumnType("nvarchar(max)");
            e.Property(x => x.ToneAndPacing).HasMaxLength(300);
            e.Property(x => x.SourceContentHash).HasMaxLength(64);
            e.Property(x => x.Version).IsRowVersion();
            e.HasIndex(x => x.ChapterId).IsUnique().HasFilter("[IsActive] = 1");
            e.HasIndex(x => new { x.WorldId, x.IsActive });
            e.HasOne(x => x.Chapter).WithMany().HasForeignKey(x => x.ChapterId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<World>().WithMany().HasForeignKey(x => x.WorldId).OnDelete(DeleteBehavior.Restrict);
        });
        b.Entity<ChapterCharacterArc>(e =>
        {
            e.Property(x => x.Role).HasMaxLength(20);
            e.Property(x => x.EmotionalState).HasMaxLength(120);
            e.Property(x => x.ArcNote).HasMaxLength(500);
            e.Property(x => x.Source).HasMaxLength(20);
            e.Property(x => x.Version).IsRowVersion();
            e.HasIndex(x => new { x.ChapterId, x.CharacterId }).IsUnique().HasFilter("[IsActive] = 1");
            e.HasIndex(x => new { x.WorldId, x.IsActive });
            e.HasIndex(x => new { x.StoryId, x.CharacterId, x.IsActive });
            e.HasIndex(x => new { x.ChapterId, x.IsActive });
            e.HasOne(x => x.Chapter).WithMany().HasForeignKey(x => x.ChapterId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.Character).WithMany().HasForeignKey(x => x.CharacterId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<World>().WithMany().HasForeignKey(x => x.WorldId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Story>().WithMany().HasForeignKey(x => x.StoryId).OnDelete(DeleteBehavior.Restrict);
            e.ToTable(t =>
            {
                t.HasCheckConstraint("CK_ChapterCharacterArcs_Role",
                    "[Role] IN ('pov','present','mentioned')");
                t.HasCheckConstraint("CK_ChapterCharacterArcs_Source",
                    "[Source] IN ('auto','ai','manual')");
            });
        });
        b.Entity<AiChatThread>(e =>
        {
            e.Property(x => x.Title).HasMaxLength(200);
            e.HasIndex(x => x.WorldId);
            e.HasOne<World>().WithMany().HasForeignKey(x => x.WorldId).OnDelete(DeleteBehavior.Restrict);
        });
        b.Entity<AiChatMessage>(e =>
        {
            e.Property(x => x.Role).HasMaxLength(16);
            e.Property(x => x.Content).HasColumnType("nvarchar(max)");
            e.Property(x => x.CitedEntitiesJson).HasColumnType("nvarchar(max)");
            e.HasIndex(x => new { x.ThreadId, x.CreatedAt });
            e.HasOne<AiChatThread>().WithMany().HasForeignKey(x => x.ThreadId).OnDelete(DeleteBehavior.Restrict);
            e.ToTable(t =>
            {
                t.HasCheckConstraint("CK_AiChatMessages_Role", "[Role] IN ('user','assistant')");
                t.HasCheckConstraint("CK_AiChatMessages_Citations", "[CitedEntitiesJson] IS NULL OR ISJSON([CitedEntitiesJson]) = 1");
            });
        });
        b.Entity<ContinuityIssue>(e =>
        {
            e.Property(x => x.Severity).HasMaxLength(8);
            e.Property(x => x.Category).HasMaxLength(24);
            e.Property(x => x.Status).HasMaxLength(12);
            e.Property(x => x.Quote).HasMaxLength(500);
            e.Property(x => x.Explanation).HasMaxLength(1000);
            e.Property(x => x.SuggestedFix).HasMaxLength(1000);
            e.HasIndex(x => new { x.ChapterId, x.Status });
            e.HasOne<World>().WithMany().HasForeignKey(x => x.WorldId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Chapter>().WithMany().HasForeignKey(x => x.ChapterId).OnDelete(DeleteBehavior.Restrict);
            e.ToTable(t =>
            {
                t.HasCheckConstraint("CK_ContinuityIssues_Severity", "[Severity] IN ('high','medium','low')");
                t.HasCheckConstraint("CK_ContinuityIssues_Category", "[Category] IN ('timeline','relation','character_state','location','other')");
                t.HasCheckConstraint("CK_ContinuityIssues_Status", "[Status] IN ('open','resolved','dismissed')");
            });
        });
        b.Entity<WorldMusicTrack>(e =>
        {
            e.Property(x => x.Title).HasMaxLength(200);
            e.Property(x => x.Artist).HasMaxLength(200);
            e.Property(x => x.FileUrl).HasMaxLength(500);
            e.Property(x => x.ContentType).HasMaxLength(100);
            e.Property(x => x.StoredFile).HasMaxLength(80);
            e.Property(x => x.Version).IsRowVersion();
            e.HasIndex(x => new { x.WorldId, x.IsActive });
            e.HasOne<World>().WithMany().HasForeignKey(x => x.WorldId).OnDelete(DeleteBehavior.Restrict);
            e.ToTable(t => t.HasCheckConstraint("CK_WorldMusicTracks_Size", "[FileSizeBytes] > 0"));
        });
        b.Entity<StoryMusicTrack>(e =>
        {
            e.HasKey(x => new { x.StoryId, x.TrackId });
            e.HasIndex(x => new { x.StoryId, x.OrderIndex });
            e.HasOne<Story>().WithMany().HasForeignKey(x => x.StoryId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<WorldMusicTrack>().WithMany().HasForeignKey(x => x.TrackId).OnDelete(DeleteBehavior.Restrict);
        });
        b.Entity<MapRoute>(e =>
        {
            e.Property(x => x.Title).HasMaxLength(200);
            e.Property(x => x.Color).HasMaxLength(32);
            e.Property(x => x.StrokeStyle).HasMaxLength(16);
            e.Property(x => x.PointsJson).HasColumnType("nvarchar(max)");
            e.Property(x => x.Notes).HasMaxLength(1000);
            e.HasIndex(x => x.MapId);
            e.HasIndex(x => new { x.WorldId, x.IsActive });
            e.HasOne<World>().WithMany().HasForeignKey(x => x.WorldId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Map>().WithMany().HasForeignKey(x => x.MapId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<Story>().WithMany().HasForeignKey(x => x.StoryId).OnDelete(DeleteBehavior.SetNull);
            e.ToTable(t =>
            {
                t.HasCheckConstraint("CK_MapRoutes_StrokeStyle",
                    "[StrokeStyle] IN ('solid','dashed','dotted')");
                t.HasCheckConstraint("CK_MapRoutes_Entity",
                    "([EntityType] IS NULL AND [EntityId] IS NULL) OR ([EntityType] IN (2, 3) AND [EntityId] IS NOT NULL)");
                t.HasCheckConstraint("CK_MapRoutes_PointsJson", "ISJSON([PointsJson]) = 1");
            });
        });
        b.Entity<MapStoryPin>(e =>
        {
            e.Property(x => x.Color).HasMaxLength(32);
            e.HasIndex(x => new { x.MapId, x.PinType, x.TargetId });
            e.HasIndex(x => new { x.WorldId, x.IsActive });
            e.HasOne<World>().WithMany().HasForeignKey(x => x.WorldId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Map>().WithMany().HasForeignKey(x => x.MapId).OnDelete(DeleteBehavior.Cascade);
            e.ToTable(t => t.HasCheckConstraint("CK_MapStoryPins_PinType",
                "[PinType] IN (5, 6)"));
        });
        b.Entity<AssetPack>().Property(x=>x.NameFa).HasMaxLength(160);
        b.Entity<Asset>(e=> {
            e.Property(x=>x.NameFa).HasMaxLength(160); e.Property(x=>x.Category).HasMaxLength(64); e.Property(x=>x.SvgUrl).HasMaxLength(2048);
            e.HasOne<AssetPack>().WithMany().HasForeignKey(x=>x.PackId).OnDelete(DeleteBehavior.Restrict); e.HasIndex(x=>new{x.PackId,x.Category});
            e.ToTable(t=>t.HasCheckConstraint("CK_Assets_Scale", "[DefaultScale] > 0"));
        });
        b.Entity<ExportLog>(e=> {
            e.Property(x=>x.Format).HasMaxLength(8); e.HasOne<User>().WithMany().HasForeignKey(x=>x.UserId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Map>().WithMany().HasForeignKey(x=>x.MapId).OnDelete(DeleteBehavior.Restrict); e.HasIndex(x=>new{x.UserId,x.ExportedAt});
            e.ToTable(t=>t.HasCheckConstraint("CK_Exports_Format", "[Format] IN ('PNG','JPG','PDF') AND [Resolution] > 0"));
        });
        b.Entity<MapIllustration>(e=> {
            e.Property(x=>x.Provider).HasMaxLength(16); e.Property(x=>x.Style).HasMaxLength(24);
            e.Property(x=>x.Prompt).HasColumnType("nvarchar(max)"); e.Property(x=>x.StoredFile).HasMaxLength(80); e.Property(x=>x.ContentType).HasMaxLength(32);
            e.HasOne<User>().WithMany().HasForeignKey(x=>x.UserId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Map>().WithMany().HasForeignKey(x=>x.MapId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(x=>new { x.UserId, x.CreatedAt }); e.HasIndex(x=>x.MapId);
            e.ToTable(t=> {
                t.HasCheckConstraint("CK_Illustrations_Provider", "[Provider] IN ('openai','gemini','grok')");
                t.HasCheckConstraint("CK_Illustrations_Style", "[Style] IN ('storybook','atlas','painted','treasure','chronicle')");
                t.HasCheckConstraint("CK_Illustrations_Size", "[Width] > 0 AND [Height] > 0");
            });
        });
        SeedData.Configure(b);
    }

    private static void ConfigureLore<T>(EntityTypeBuilder<T> entity) where T : class, ILoreContent
    {
        entity.Property(x => x.Summary).HasMaxLength(500);
        entity.Property(x => x.AvatarUrl).HasMaxLength(500);
        entity.Property(x => x.ContentJson).HasColumnType("nvarchar(max)");
        entity.Property(x => x.AttributesJson).HasColumnType("nvarchar(max)");
    }
}
