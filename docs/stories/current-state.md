# Afsan stories feature — current state

Reviewed 2026-11-26. Baseline for the world **داستان‌ها** (stories) studio: data model, API, authoring UI/UX, AI helpers, publication/reader, map overlay, and related surfaces. Use this when changing the feature.

Live route shape (world management):

`/worlds/{worldId}?tab=stories&type={storyId}&entry={chapterId}`

- `type` = active **story** id  
- `entry` = active **chapter** id  
- Omitting either lets the UI auto-select the first story / first chapter.

Auth is required. An unauthenticated visit to that URL only shows the world-management gate (“از بخش حساب کاربری وارد شوید”); story APIs are under `RequireAuthorization`.

---

## What users can do today

Inside a world, **داستان‌ها** is a Farsi RTL writing studio with two modes:

1. **نویسنده (write)** — chapter list rail + TipTap manuscript editor, metadata, autosave, AI continuity/extraction, chapter delete, manuscript export.
2. **تخته فصل‌ها (beat board)** — sortable card grid of chapter beats (title, summary clamp, POV avatar, place, status). Drag to reorder. Click selects a chapter (URL updates) but stays on the board; switching back to write opens that chapter.

Stories belong to one world. Chapters belong to one story, ordered by `OrderIndex`. Soft-delete (`IsActive = false`) is used for both. Chapter body is TipTap/ProseMirror JSON (`ContentJson`) with optional `@` entity mentions into the world bible.

---

## Information architecture & routing

| Concern | Implementation |
| --- | --- |
| World tab | `WorldView` includes `'stories'`; nav label **داستان‌ها**, icon `PenLine` ([WorldNavigation.tsx](../../frontend/src/WorldNavigation.tsx)) |
| Shell | Lazy `WorldStories` inside [WorldWorkspace.tsx](../../frontend/src/WorldWorkspace.tsx); studio views: boards / events / stories |
| URL helpers | [routes.ts](../../frontend/src/routes.ts) `worldPath(id, 'stories', chapterId, storyId)` |
| Dirty / leave | Workspace `dirty` + `approveDiscard` (app dialog) before story switch, chapter switch, mode switch, create |
| Deep links from lore | Entity type `6` = chapter, `7` = story → stories tab ([connectedLore.ts](../../frontend/src/connectedLore.ts)) |

Selection callbacks rewrite the address:

- Select story → `setAddress('stories', undefined, true, storyId)`
- Select chapter → `setAddress('stories', chapterId, true, storyId)`

---

## UI / UX (authoring studio)

Primary UI: [WorldStories.tsx](../../frontend/src/WorldStories.tsx) · styles in [worldPages.css](../../frontend/src/worldPages.css) (`.world-stories`, `.story-*`).

### Header (`story-selector`)

- Horizontal list of story title chips (`aria-pressed` for active).
- **داستان تازه** — creates with default title `داستان تازه`, status `draft`.
- Mode toggle: **نویسنده** / **تخته فصل‌ها** (discard confirm if dirty).
- **خروجی** (`ManuscriptExport`) when a story is active — disabled while dirty or busy; needs at least one chapter.

There is **no** in-studio UI to rename a story, edit synopsis/cover/status, or delete a story, even though the API supports update/delete.

### Write mode layout

Responsive grid: ~24% chapter rail + editor pane; stacks to one column under `760px`.

**Chapter rail**

- Heading **فصل‌ها** + icon create.
- DnD list (`@dnd-kit`, vertical). Each row: grip, status color dot, title, word count (`fa-IR`).
- Status dots: outline gray, draft gold, revised blue, final green.

**Editor pane**

- Title input (max 200), status `<select>` (طرح / پیش‌نویس / بازنویسی / نهایی).
- Meta pickers (search-as-you-type into world entities):
  - شخصیت راوی → Character  
  - مکان → Place  
  - رویداد مرتبط → Event  
- Live word count + **در حال ذخیره…** / **ذخیره‌شده**.
- Actions: **بررسی تناقض‌ها**, **استخراج به دفتر جهان**, **حذف** (confirm via `useActionDialog`).
- Summary textarea (max 500).
- Lazy TipTap [LoreEditor](../../frontend/src/LoreEditor.tsx): mentions, selection bubble **استخراج به دفتر جهان**.

**Autosave**

- Debounced 800 ms after any patch.
- Optimistic local draft; PUT with row `version`; queues overlapping edits; aborts on unmount.
- Word count recomputed client-side from JSON text (mentions count as `@label`).

### Beat board

- Card grid (`rectSortingStrategy`); whole card is a drag handle.
- Shows summary (3-line clamp), POV avatar, place name, status label.
- Create chapter from board header.
- Selecting a card does **not** auto-switch to write mode.

### Empty / error states

- No stories: **هنوز داستانی ساخته نشده است.**
- No chapter selected: **یک فصل را انتخاب کنید.**
- Errors via `role="alert"` inline message string.
- Suspense fallback: **در حال آماده‌سازی کارگاه داستان…**

### Accessibility notes

- Section `aria-label="داستان‌ها"`.
- Mode toggle is a `role="group"`.
- Confirmations use app dialogs (not `window.confirm`); Escape cancels.
- Chapter delete confirms with title + chapter name.
- Many controls use `bdi` / `dir="auto"` for mixed-script titles.

---

## Frontend modules map

| File | Role |
| --- | --- |
| [WorldStories.tsx](../../frontend/src/WorldStories.tsx) | Studio shell, write/board, autosave, reorder, MetaPicker |
| [timeline.ts](../../frontend/src/timeline.ts) | Story/chapter types, paths, list/get helpers, word/text utils, status labels |
| [ChapterAi.tsx](../../frontend/src/ChapterAi.tsx) | Continuity drawer + lore extraction dialog |
| [aiLore.ts](../../frontend/src/aiLore.ts) | AI client for chapter continuity & extract/commit |
| [PublicationTools.tsx](../../frontend/src/PublicationTools.tsx) | `ManuscriptExport` + share link story cutoffs |
| [publication.ts](../../frontend/src/publication.ts) | Download client (`/stories/{id}/export` vs bible) |
| [LoreEditor.tsx](../../frontend/src/LoreEditor.tsx) | Shared rich text + mention + extract bubble |
| [ReaderPortal.tsx](../../frontend/src/ReaderPortal.tsx) | Public reader stories tab + spoiler shield |
| [MapStoryOverlay.tsx](../../frontend/src/MapStoryOverlay.tsx) / [mapStory.ts](../../frontend/src/mapStory.ts) | Map pins/routes tied to chapters & stories |
| [WorldDashboard.tsx](../../frontend/src/WorldDashboard.tsx) | Story/chapter/word KPIs + writing trend chart |
| [LoreBoards.tsx](../../frontend/src/LoreBoards.tsx) / [LoreBoardPanels.tsx](../../frontend/src/LoreBoardPanels.tsx) | Chapter nodes, “افزودن هم‌فصل‌ها”, open chapter URL |

Client API base paths (via `api()` → `/api/...`):

- `GET/POST /worlds/{world}/stories`
- `PUT/DELETE /worlds/{world}/stories/{storyId}` (client helpers exist only via raw `api` for create today)
- `GET/POST /worlds/{world}/stories/{storyId}/chapters`
- `PUT .../chapters/reorder`
- `GET/PUT/DELETE .../chapters/{chapterId}`

---

## Backend: domain & persistence

### Entities

**Story** ([Story.cs](../../src/Afsan.Domain/Entities/Story.cs))

| Field | Notes |
| --- | --- |
| Id, WorldId | Guids |
| Title | required, max 200 |
| Synopsis | optional, max 1000 |
| CoverUrl | optional, max 500 |
| Status | `draft` \| `in_progress` \| `completed` (DB check) |
| IsActive | soft delete |
| Version | SQL `rowversion` |

**Chapter** ([Chapter.cs](../../src/Afsan.Domain/Entities/Chapter.cs))

| Field | Notes |
| --- | --- |
| Id, StoryId, WorldId | Guids; Story FK Restrict |
| Title | max 200 |
| OrderIndex | int; indexed with StoryId |
| Summary | max 500 |
| ContentJson | nvarchar(max) TipTap JSON |
| WordCount | int; server recalculates on content sync |
| PovCharacterId | optional → Characters, SetNull |
| PlaceId | optional → Places, SetNull |
| TimelineEventId | optional → WorldEvents, SetNull |
| Status | `outline` \| `draft` \| `revised` \| `final` |
| IsActive, Version | soft delete + concurrency |

**WritingLog** ([WritingLog.cs](../../src/Afsan.Domain/Entities/WritingLog.cs)) — daily per world: `WordsAdded`, `TotalWordCount`; unique `(WorldId, Date)`. Updated on chapter create/update when word count rises.

**ContinuityIssue** — AI findings per chapter: severity, category, quote, explanation, suggestedFix, status `open|resolved|dismissed`.

**MapStoryPin** — map overlay pins; `PinType` constrained to Event (5) or Chapter (6).

**WorldShareLink** — optional `MaxStoryId` + `MaxChapterOrder` for spoiler cutoffs (check: chapter order requires story id).

Entity type enum: `Chapter = 6`, `Story = 7` ([WorldEntityType.cs](../../src/Afsan.Domain/Entities/WorldEntityType.cs)).

Introduced in migration `TimelineAndStories` ([20261123155609_TimelineAndStories.cs](../../src/Afsan.Infrastructure/Persistence/Migrations/20261123155609_TimelineAndStories.cs)). EF config in [AfsanDbContext.cs](../../src/Afsan.Infrastructure/Persistence/AfsanDbContext.cs).

---

## Backend: story & chapter API

Mapped in [StoryEndpoints.cs](../../src/Afsan.API/Features/StoryEndpoints.cs) via `app.MapStories()` ([Program.cs](../../src/Afsan.API/Program.cs)).

All routes: `/api/worlds/{worldId}/...`, authorized, world ownership required (`OwnsWorld` / `OwnedStories`). Missing ownership → `404`.

### Stories

| Method | Path | Behavior |
| --- | --- | --- |
| GET | `/stories` | Active stories by title; includes `chapterCount`, `wordCount`, `version` |
| POST | `/stories` | Create; validates title/status/synopsis/cover; returns `{ id, version }` |
| PUT | `/stories/{storyId}` | Update metadata; optimistic concurrency via body `version` → `409` stale |
| DELETE | `/stories/{storyId}` | Soft-deactivate story **and** all active chapters; strips ConnectedLore connections; `If-Match` version |

### Chapters

| Method | Path | Behavior |
| --- | --- | --- |
| GET | `.../chapters` | Ordered list; resolves POV/place/event display cards |
| POST | `.../chapters` | Appends at `max(OrderIndex)+1`; optional content + mention sync; writing log |
| GET | `.../chapters/{id}` | Detail including parsed `contentJson` |
| PUT | `.../chapters/{id}` | Full chapter write + content/mention sync + word count + writing log; returns `{ version, wordCount }` |
| DELETE | `.../chapters/{id}` | Soft-deactivate + remove connections; `If-Match` |
| PUT | `.../chapters/reorder` | Body `{ orderedIds }`; must be permutation of all active chapter ids |

**Validation highlights**

- Story statuses: `draft`, `in_progress`, `completed`.
- Chapter statuses: `outline`, `draft`, `revised`, `final`.
- Linked character/place/event must belong to the same world (place/character existence; event must be active).
- Content goes through `ConnectedLore.ApplyContent` (mention graph); invalid mentions → ConnectedLore error payload.
- Deletes/updates use rowversion concurrency (`Stale()` → conflict).

Default create payloads from UI:

- Story: `{ title: 'داستان تازه', status: 'draft' }`
- Chapter: `{ title: 'فصل تازه', status: 'outline' }`

---

## AI features tied to chapters

[AiLoreEndpoints.cs](../../src/Afsan.API/Features/AiLoreEndpoints.cs) · UI [ChapterAi.tsx](../../frontend/src/ChapterAi.tsx)

| Capability | API | UX |
| --- | --- | --- |
| Continuity check | `POST /chapters/{id}/continuity-check` (rate limit `lore-ai`) | Drawer lists issues by severity; resolve / dismiss; re-check only when chapter not dirty |
| List/update issues | `GET .../continuity-issues`, `PATCH .../{issueId}` | Persisted open/resolved/dismissed |
| Extract lore | `POST /ai/extract-lore` | Full chapter text or editor selection → proposed entities/relations |
| Commit extraction | `POST /ai/extract-lore/commit` | User selects/edits drafts, then commits into world bible |

Canon context for AI includes stories/chapters ([WorldContextBuilder.cs](../../src/Afsan.Infrastructure/Lore/WorldContextBuilder.cs)). Categories: timeline, relation, character_state, location, other. Severities: high / medium / low.

---

## Publication, sharing, reader

### Manuscript export

- UI: **خروجی** on stories header → PDF / DOCX / Markdown; optional summaries + TOC; chapter checkboxes.
- API: `POST /api/worlds/{worldId}/stories/{storyId}/export` ([PublicationExports.cs](../../src/Afsan.API/Features/PublicationExports.cs)), rate limit `publication-export`.
- Builds a TipTap→HTML/Markdown document titled with the story; subtitle **دست‌نوشته**.

World bible export is separate and does **not** include stories/chapters as a section type.

### Share links

Share dialog can set `maxStoryId` and chapter cutoff (only chapters with status `final` appear in the cutoff picker). Allowed section flag `stories` gates reader manuscript access.

### Public reader

[PublicReaderEndpoints.cs](../../src/Afsan.API/Features/PublicReaderEndpoints.cs) · [ReaderPortal.tsx](../../frontend/src/ReaderPortal.tsx)

- Only chapters with status **`final`** are published.
- Spoiler shield: reader-local or link-level max story / max chapter order / max timeline sort.
- Stories tab lists story → ordered chapter buttons; detail loads chapter content.
- Search matches chapter titles (and parent story title).

---

## Integrations outside the stories tab

### World dashboard

KPIs: active stories, total words, chapter status histogram, 30-day writing trend from `WritingLogs` ([CustomEntityEndpoints](../../src/Afsan.API/Features/CustomEntityEndpoints.cs) dashboard payload · [WorldDashboard.tsx](../../frontend/src/WorldDashboard.tsx)). Quick link to stories tab showing chapter count.

### Lore boards

Chapters are first-class board entities. Panel can open `/worlds/{world}/stories/{storyId}/chapters/{chapterId}` (workspace deep-link semantics), expand **هم‌فصل‌ها**, and show a story preview via `LoreStory`. Neighbor discovery: same POV character, place, timeline event, or mentions.

### Connected lore / search

Entity search includes Story and Chapter titles (Persian ی/ک normalized). Mentions from chapter bodies are tracked; removing a chapter clears its connections.

### Map story overlay

[MapStoryEndpoints.cs](../../src/Afsan.API/Features/MapStoryEndpoints.cs)

- Overlay aggregates place chapter counts, chapter pins (`PinType` Chapter), routes optionally tagged with `StoryId`.
- Timeline meta includes world stories list for filtering/playback.
- UI can drop chapter pins and open notebook URLs into the stories studio.

---

## Status vocabularies (UI labels)

**Story** (`storyStatuses` in timeline.ts — API only today in create default):

| Key | Label |
| --- | --- |
| draft | پیش‌نویس |
| in_progress | در حال نوشتن |
| completed | تمام‌شده |

**Chapter** (`chapterStatuses`):

| Key | Label |
| --- | --- |
| outline | طرح |
| draft | پیش‌نویس |
| revised | بازنویسی |
| final | نهایی |

Reader & share cutoffs treat **final** as the publishable chapter set.

---

## UX flows (happy paths)

```text
World nav → داستان‌ها
  → auto-select first story & first chapter (or URL type/entry)
  → write mode: edit title/meta/body → 800ms autosave
  → reorder chapters via drag (rail or board)
  → AI continuity / extract optional
  → manuscript export (saved state only)
  → chapter delete → select next/first remaining
```

Dirty guards fire when changing story, chapter, mode, or creating while unpublished edits exist. Workspace also flushes lore-board pending work through `approveDiscard`.

---

## Current gaps / limits relevant to changes

These are observed product gaps in the **current** codebase (useful when scoping a redesign):

1. **Story metadata UI missing** — API supports synopsis, coverUrl, status, rename, delete; studio only creates with a fixed title and never updates/deletes stories.
2. **Beat board is overview-only** — selecting a card does not open the editor; no inline edit of summary/status on cards.
3. **No story-level word/chapter stats in the header** — list API returns them; chips show title only.
4. **Autosave conflict UX** — stale version surfaces as a generic error message; no merge/reload affordance.
5. **MetaPicker** — search open state is fragile (no explicit outside-click close); empty query shows no suggestions.
6. **Publication** — reader only ships `final` chapters; writers can export any selected chapters regardless of status.
7. **Writing log** — only counts **increases** in word count (decreases do not reduce `WordsAdded`; total is recomputed).
8. **Unauthenticated deep links** — URL is preserved but content never loads until login from account UI.
9. **CoverUrl** — stored and validated; no upload/picker wired in stories UI.

---

## Key source index

```text
frontend/src/WorldStories.tsx          # main studio
frontend/src/timeline.ts               # types + REST helpers
frontend/src/ChapterAi.tsx             # AI dialogs
frontend/src/PublicationTools.tsx      # manuscript export + share story fences
frontend/src/ReaderPortal.tsx          # public stories reading
frontend/src/MapStoryOverlay.tsx       # map ↔ chapter pins/routes
frontend/src/worldPages.css            # layout/visual tokens for stories
src/Afsan.API/Features/StoryEndpoints.cs
src/Afsan.API/Features/PublicationExports.cs
src/Afsan.API/Features/AiLoreEndpoints.cs
src/Afsan.API/Features/MapStoryEndpoints.cs
src/Afsan.API/Features/PublicReaderEndpoints.cs
src/Afsan.Domain/Entities/Story.cs
src/Afsan.Domain/Entities/Chapter.cs
src/Afsan.Domain/Entities/WritingLog.cs
src/Afsan.Domain/Entities/ContinuityIssue.cs
src/Afsan.Domain/Entities/MapStoryPin.cs
```

When modifying this feature, keep soft-delete + rowversion concurrency, ConnectedLore mention sync on content writes, and the URL contract (`tab` / `type` / `entry`) stable unless routing is intentionally redesigned.
