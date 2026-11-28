# Afsan world / story / timeline / calendar — current state

Reviewed 2026-11-27. Baseline for world container, stories/chapters, world events (گاه‌شمار), and fictional calendar (تقویم جهان). Use this when extending chronology or story structure.

**Product model:** there is no separate `Timeline` or `Era` table. The world timeline is the ordered set of `WorldEvent` rows (`WorldEntityType.Event = 5`). Eras live inside `WorldCalendar.ErasJson`. Narrative unit is `Chapter` (no `Scene` entity).

Live route shapes:

| Surface | URL |
| --- | --- |
| World cabinet | `/worlds/{worldId}?tab=…` |
| Events (گاه‌شمار) | `/worlds/{worldId}?tab=events&entry={eventId}` |
| Story (no chapter) | `/worlds/{worldId}?tab=stories&type={storyId}` |
| Chapter | `/worlds/{worldId}?tab=stories&type={storyId}&entry={chapterId}` |
| Dashboard | `/worlds/{worldId}/dashboard` |
| Public reader | `/w/{slug}` |

Auth is required for world APIs (`RequireAuthorization`); only for worlds the user owns. Calendar has no dedicated `tab=` — it opens from header publication tools.

---

## 1. Domain & Database Schema

EF hub: [`AfsanDbContext.cs`](../../src/Afsan.Infrastructure/Persistence/AfsanDbContext.cs). Chronology migrations: `TimelineAndStories`, `addNewEntities2` (map routes/pins), `Phase7CalendarExportsReaderPortal` (calendar + structured event dates + share cutoffs).

### Core entities

| Entity | File | Key fields | Relations / notes |
| --- | --- | --- | --- |
| `World` | [`World.cs`](../../src/Afsan.Domain/Entities/World.cs) | `Id`, `UserId`, `Name`, `DefaultArtStyle`, `Version` | FK → User. No created/updated stamps. |
| `Story` | [`Story.cs`](../../src/Afsan.Domain/Entities/Story.cs) | `WorldId`, `Title`, `Synopsis`, `CoverUrl`, `Status` (`draft` / `in_progress` / `completed`), `IsActive`, `Version` | FK → World. Soft-delete via `IsActive`. No in-world dates. |
| `Chapter` | [`Chapter.cs`](../../src/Afsan.Domain/Entities/Chapter.cs) | `StoryId`, `WorldId`, **`OrderIndex`**, `Summary`, `ContentJson`, `WordCount`, `PovCharacterId`, `PlaceId`, **`TimelineEventId`**, `Status` (`outline`/`draft`/`revised`/`final`), `IsActive`, `Version` | FKs → Story, World, Character (POV), Place, **WorldEvent** as `TimelineEvent` (SetNull). Index `(StoryId, OrderIndex)`. Story order ≠ calendar time. |
| `WorldEvent` | [`WorldEvent.cs`](../../src/Afsan.Domain/Entities/WorldEvent.cs) | `Title`, `Summary`, `ContentJson`; free-text **`Era`**, **`DateLabel`**; **`SortOrder`** (double); structured **`CalendarEraId`**, **`CalendarYear`/`Month`/`Day`**; `Category`, `Color`, `PlaceId`, `IsActive`, `Version` | FK → World, Place (SetNull). Indexes `(WorldId, SortOrder)`, `(WorldId, PlaceId)`, `(WorldId, IsActive)`. Check: category enum; calendar parts all-null or all-set + positive. |
| `WorldCalendar` | [`WorldCalendar.cs`](../../src/Afsan.Domain/Entities/WorldCalendar.cs) | `WorldId` (**unique**), `Name`, **`ErasJson`**, **`MonthsJson`**, `DaysPerWeek`, `WeekdaysJson`, `IsActive` | One calendar per world. Eras/months are JSON (`CalendarEra` / `CalendarMonth` via [`CalendarDateService`](../../src/Afsan.Application/Lore/CalendarDateService.cs)). No rowversion. |
| `WorldEventParticipant` | [`WorldEventParticipant.cs`](../../src/Afsan.Domain/Entities/WorldEventParticipant.cs) | `EventId`, `EntityType`, `EntityId`, `Role`, `IsActive` | FK → WorldEvent. Types **2=Character, 3=Group** only. Unique `(EventId, EntityType, EntityId)` when active. |

### Chronology-adjacent entities

| Entity | Chronology role |
| --- | --- |
| `Place` | Optional `PlaceId` on events and chapters; no own date fields. |
| `Character` | Event participant; chapter POV; no birth/death in-world dates. |
| `MapStoryPin` | `PinType` **Event (5)** or **Chapter (6)** + `TargetId`; map overlay pins. |
| `MapRoute` | `StartSortOrder` / `EndSortOrder`; optional `StoryId`; points JSON may carry `sortOrder`. |
| `EntityRelation` | Optional `StartSortOrder` / `EndSortOrder` (board / graph time filter; not FK to events). |
| `EntityMention` | Polymorphic text mentions can reference events/chapters. |
| `WorldShareLink` | **`MaxTimelineSortOrder`**, `MaxStoryId`, `MaxChapterOrder` — reader spoiler fences. |
| `WritingLog` | Real-world author `DateOnly` metrics; not in-world calendar. |
| `ContinuityIssue` | Category can be `timeline`; AI continuity vs chapter, not persisted world dates. |

### `WorldEntityType`

[`WorldEntityType.cs`](../../src/Afsan.Domain/Entities/WorldEntityType.cs): `Place=1`, `Character=2`, `Group=3`, `Map=4`, **`Event=5`**, **`Chapter=6`**, **`Story=7`**, `CustomEntity=8`, `LoreBoard=9`.

### Schema gaps (no tables)

- No `Timeline`, `Era`, or `Scene` entities.
- `CalendarEraId` is **not** an EF FK to calendar eras (eras are JSON ids only).
- Events are world-scoped only (no `StoryId` on `WorldEvent`).
- No time-of-day / duration on events.

---

## 2. Backend API Surface

### World ([`WorldEndpoints.cs`](../../src/Afsan.API/Features/WorldEndpoints.cs))

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/worlds` | List user worlds + counts |
| POST | `/api/worlds` | Create world |
| PUT | `/api/worlds/{worldId}` | Rename / default art style |
| GET | `/api/worlds/{worldId}/dashboard` | Dashboard preview |
| GET/POST/GET/PUT/DELETE | `/api/worlds/{worldId}/places[…]` | Place CRUD + map links/markers |
| PUT | `/api/maps/{mapId}/world` | Assign map to world |
| GET | `/api/maps/{mapId}/place-links` | Place–map links |

### Stories & chapters ([`StoryEndpoints.cs`](../../src/Afsan.API/Features/StoryEndpoints.cs))

Base: `/api/worlds/{worldId}`

| Method | Route | Purpose |
| --- | --- | --- |
| GET/POST | `/stories` | List / create stories |
| PUT/DELETE | `/stories/{storyId}` | Update / soft-delete story |
| GET | `/stories/{storyId}/recap` | Chapter recap + AI summary staleness |
| GET/POST | `/stories/{storyId}/chapters` | List / create chapters |
| PUT | `/stories/{storyId}/chapters/reorder` | Set `OrderIndex` from `OrderedIds` |
| GET/PUT/DELETE | `/stories/{storyId}/chapters/{chapterId}` | Chapter CRUD; body includes **`TimelineEventId`** |
| GET/POST/GET | `/writing-today`, `/writing-sprints`, `/writing-heatmap` | Author-time writing metrics |

Related (other files): chapter cast / character arcs (`ChapterArcEndpoints`), chapter images, AI summaries / continuity.

### Events / timeline ([`EventEndpoints.cs`](../../src/Afsan.API/Features/EventEndpoints.cs))

Base: `/api/worlds/{worldId}/events`

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `` | List; query `era`, `category`, `placeId`, `characterId`; order by `SortOrder` |
| POST | `` | Create event + participants |
| GET | `/{eventId}` | Detail + `contentJson` |
| PUT | `/{eventId}` | Update; structured dates via calendar fields + `UseStructuredDate` |
| DELETE | `/{eventId}` | Soft-delete + deactivate participants |

No dedicated bulk reorder endpoint; `SortOrder` set per PUT (or derived from calendar format).

### Calendar ([`CalendarEndpoints.cs`](../../src/Afsan.API/Features/CalendarEndpoints.cs))

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/worlds/{worldId}/calendar` | `CalendarDefinition`, or **204** if none |
| PUT | `/api/worlds/{worldId}/calendar` | Upsert; reformats structured-dated events or **409** |

Service: [`CalendarDateService`](../../src/Afsan.Application/Lore/CalendarDateService.cs) — validate, read/write JSON calendar, `Format`/`Apply` → sets `Era`, `DateLabel`, `SortOrder` on `WorldEvent`. Weekdays stored; not used in label/sort math.

### Map story overlay ([`MapStoryEndpoints.cs`](../../src/Afsan.API/Features/MapStoryEndpoints.cs))

Base: `/api/worlds/{worldId}/maps/{mapId}`

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/story-overlay` | Places, routes, pins, **`timelineMeta`** (`min`/`max` sort, eras, stories) |
| POST/PUT/DELETE | `/routes[/{routeId}]` | Map routes with sort range |
| POST/PUT/DELETE | `/story-pins[/{pinId}]` | Pins for Event or Chapter |

### Share / reader / related

| Area | Routes / notes |
| --- | --- |
| Share links | Auth CRUD `/api/worlds/{worldId}/share-links` — includes `MaxTimelineSortOrder` ([`ShareLinkEndpoints.cs`](../../src/Afsan.API/Features/ShareLinkEndpoints.cs)) |
| Public reader | `/api/public/worlds/{slug}/…` — overview includes **timeline** event list (`Id`, `Name`, `DateLabel`, `Era`, `SortOrder`) |
| Lore boards | Can place Event nodes; board context uses event `SortOrder` |
| Connected lore | Search / relations / mentions include Event; relations carry optional sort range |
| Export bible | Events section included |
| AI lore extract | Can create `WorldEvent` drafts with `DateLabel` / `Era` |

---

## 3. Frontend Architecture

Routing: [`routes.ts`](../../frontend/src/routes.ts). Hub: [`WorldWorkspace.tsx`](../../frontend/src/WorldWorkspace.tsx). No world Zustand store — local React state in child views. Map editor store (`store.ts`) is separate.

### Pages / major components

| File | Role |
| --- | --- |
| `WorldWorkspace.tsx` | World library + cabinet tabs; lazy-loads events/stories/boards |
| `WorldNavigation.tsx` | Sidebar; studio tabs include `events`, `stories`, `boards` |
| `WorldEvents.tsx` | گاه‌شمار CRUD, filters, era-grouped list, structured-date editor |
| `WorldStories.tsx` | Story studio; chapter meta includes timeline-event picker |
| `PublicationTools.tsx` | **تقویم جهان** modal (`CalendarDialog`), share, export |
| `MapStoryOverlay.tsx` | Map editor timeline scrubber / pins / routes |
| `LoreBoards.tsx` | Board scrubber via `timelineMeta` / relation sort ranges |
| `ReaderPortal.tsx` | Public timeline section from share overview |
| `WorldDashboard.tsx` | `/worlds/{id}/dashboard` analytics |

Valid `tab` values: `maps` | `places` | `characters` | `factions` | `boards` | **`events`** | **`stories`** | `customs`.

Stories convention: **`type` = storyId**, **`entry` = chapterId**.

### API / type modules

| Module | Contents |
| --- | --- |
| [`timeline.ts`](../../frontend/src/timeline.ts) | `WorldEvent*`, `Story*`, `Chapter*` types; list/get helpers for events/stories/chapters (create/update often inline `api()` in pages) |
| [`publication.ts`](../../frontend/src/publication.ts) | `WorldCalendar`, `Era`, `Month`, `CalendarDate`, `calendarLabel`, `loadCalendar`, share types |
| [`mapStory.ts`](../../frontend/src/mapStory.ts) | Overlay API + sort-order timeline meta |
| [`boardData.ts`](../../frontend/src/boardData.ts) | Board `TimelineMeta` for scrubber |
| [`worlds.ts`](../../frontend/src/worlds.ts) | World / place helpers; locations may remember `eventId` / `storyId` / `chapterId` |
| [`connectedLore.ts`](../../frontend/src/connectedLore.ts) | Entity type → tab (`5→events`, `6/7→stories`) |

### Chapter ↔ timeline wiring (UI)

In story studio, chapter metadata picker **رویداد مرتبط** sets `timelineEventId` on chapter PUT. Cast, AI summary, music, and art are chapter/story features orthogonal to calendar dates.

---

## 4. Timeline & Calendar Status

### What already exists

| Capability | Status | Where |
| --- | --- | --- |
| World timeline nodes | **Full** | `WorldEvent` + `/events` CRUD + `WorldEvents` tab |
| Chronological order | **Full** | Primary key: `SortOrder`; calendar `Format` overwrites it when structured |
| Free-text chronology | **Full** | `Era` + `DateLabel` without calendar |
| Fantasy calendar (1 per world) | **Full** | `WorldCalendar` + GET/PUT + `CalendarDialog` |
| Structured event dates | **Full** | Four columns + `useStructuredDate`; API fills `Era`/`DateLabel`/`SortOrder` |
| Chapter ↔ event link | **Partial** | Optional `Chapter.TimelineEventId` (one anchor; many chapters may share) |
| Event participants | **Partial** | Characters & factions only |
| Map timeline overlay | **Partial** | Pins (event/chapter), routes with sort range, overlay meta |
| Board time filter | **Partial** | Relation `Start`/`EndSortOrder` + board scrubber |
| Reader spoiler fence | **Partial** | `MaxTimelineSortOrder` + public timeline list |
| Export / AI draft events | **Partial** | Bible export; AI may insert events with labels |

### What can link to timeline events

| Link | Mechanism |
| --- | --- |
| Chapter | FK `TimelineEventId` → `WorldEvents.Id` |
| Map pin | `MapStoryPin` with `PinType=Event`, `TargetId` |
| Place | `WorldEvent.PlaceId` (and chapter place separately) |
| Character / Group | `WorldEventParticipant` |
| Lore board | Node `EntityType=Event` |
| Mentions / relations | Polymorphic `WorldEntityType.Event` (+ optional relation sort range) |
| Reader / share | Events in catalog; cutoff by `SortOrder` |

**Not FK-linked to events:** Story (world-scoped events only), Map (except pins/routes), Character birth/death, Places as dated entities, Scenes (N/A).

### Completely missing (for richer World Calendar / Story Timeline)

| Gap | Detail |
| --- | --- |
| Dedicated `Timeline` resource | Timeline *is* the events list; no `/timeline` entity or route |
| `Era` table / CRUD | Eras only inside calendar JSON; event list groups by free-text `era` string |
| `Scene` entity | Chapters only |
| Story-level chronology | No story date range or story↔timeline FK |
| Character / place in-world dates | No birth, death, founding year fields |
| Bulk event reorder API | Per-event `SortOrder` only |
| Calendar route / tab | Modal only; no `tab=calendar`; no public GET calendar |
| Unified sorted timeline UI | `WorldEvents` groups by era string; no single cross-era `sortOrder` timeline page |
| Structured date in event reader UI | Reader shows `era`/`dateLabel`; does not recompute via `calendarLabel` client-side |
| Weekday / time / duration | Weekdays stored unused; no clock time or event span |
| Calendar FK integrity | `CalendarEraId` not DB-enforced against `ErasJson` |
| Map pin for Story | Pins: Event + Chapter only |
| Map overlay ≠ cabinet | `timelineCursor` in map editor is independent of `WorldEvents` |

### Mental model

```text
World
├── WorldCalendar?          (0..1; eras/months JSON)
├── WorldEvent[]            (= timeline nodes; SortOrder ± structured date)
│   ├── Place?
│   └── Participants[]      (Character | Group)
├── Story[]
│   └── Chapter[]           (OrderIndex; optional TimelineEventId)
└── Map overlay             (pins → Event|Chapter; routes → sort range)
```
