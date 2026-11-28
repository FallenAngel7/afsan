# Afsan characters feature — current state

Reviewed 2026-11-27. Baseline for world **شخصیت‌ها** (characters): domain model, lore CRUD, story-studio cast / dossier / name recognition, story arc matrix, and related surfaces. Use this when improving the feature.

Characters are world-bible entities (`WorldEntityType.Character = 2`). They are authored mainly under the characters tab, then reused heavily in the stories studio (POV, cast, hover, Codex) and connected lore (relations, boards, AI extraction).

Live route shapes:

| Surface | URL |
| --- | --- |
| World bible list / detail | `/worlds/{worldId}?tab=characters&entry={characterId}` |
| Story studio (uses characters) | `/worlds/{worldId}?tab=stories&type={storyId}&entry={chapterId}` |

Auth is required. Character APIs live under `RequireAuthorization` and only for worlds the user owns.

---

## What users can do today

### World bible (دفتر جهان)

On the **شخصیت‌ها** tab ([WorldLore.tsx](../../frontend/src/WorldLore.tsx)):

- List, search, create, edit, and delete characters.
- Edit name, aliases, subtitle (نقش در داستان), summary, rich story (`ContentJson` via TipTap), custom attributes, notes, home place, and faction memberships.
- Upload an avatar (`POST …/avatar` through connected-lore profile chrome).
- Edit **قوس شخصیت** (life-story arc) in a dedicated dialog; can save via full PUT or a dedicated PATCH that only updates `ArcJson`.
- See semantic relations / mentions (connected lore) and faction memberships on the detail pane.
- Open related places/factions/other entities without leaving the workspace.

### Stories studio (داستان‌ها)

Inside chapter writing ([WorldStories.tsx](../../frontend/src/WorldStories.tsx)):

- Pick a POV character on the chapter.
- Auto-build chapter cast from `@` mentions, plain-text name recognition, and POV; manually add / edit / remove cast rows (role, emotional state, arc note).
- Hover a highlighted name → **memory pill** (avatar, status, one-line hook, last seen with mood, relation to the chapter's POV); click / open → **Character Codex** sheet (overview, قطب‌نمای قوس, relations, chapter appearances) that stays open while writing.
- In the Codex: edit the current chapter's role / mood / arc note inline (existing cast PUT, with the row's version), change the character's status from the header, and keep a pinned **یادداشت پیوستگی** scratchpad (autosaves on pause and blur).
- Type `@NewName` with no matching character → **ساخت سریع شخصیت** row opens a popover (name, role, tier) that creates the character and inserts the mention.
- Jump from Codex appearances to other chapters.
- View a story-level **مسیر شخصیت‌ها** matrix (`StoryArcMatrix`) of role presence across chapters.
- AI chapter summary can push emotional/arc notes into cast rows.

### Elsewhere

- Places show characters whose `HomePlaceId` points at them.
- Lore boards can pin characters; entity search / mentions treat Character as a first-class type.
- AI lore extraction can create character drafts into the world.
- Publication / reader / map-story overlays resolve character names where linked.

---

## Domain model

### `Character` ([Character.cs](../../src/Afsan.Domain/Entities/Character.cs))

Implements `ILoreContent`. Table: `Characters`.

| Field | Storage / notes |
| --- | --- |
| `Id` | Guid PK |
| `WorldId` | FK → Worlds, Restrict |
| `HomePlaceId` | optional FK → Places, SetNull |
| `HomePlace` | navigation |
| `Name` | nvarchar(160), indexed with WorldId |
| `Aliases` | string[] (EF primitive collection → nvarchar(max) JSON-ish) |
| `Summary` | max 500 (ILoreContent) |
| `Subtitle` | max 500 — UI: نقش در داستان / Codex `roleOrTitle` |
| `ContentJson` | nvarchar(max) — TipTap / lore document JSON |
| `AvatarUrl` | max 500 |
| `AttributesJson` | nvarchar(max) — array of `{ key, value }` |
| `ArcJson` | nvarchar(max), nullable — story-life arc DTO (not chapter cast) |
| `Notes` | max 16000 |
| `Status` | max 20, default `Alive`; check `Alive \| Deceased \| Missing \| Unknown \| Retired` |
| `Tier` | max 20, default `Supporting`; check `Main \| Supporting \| Minor \| Historical` |
| `IsArchived` | bool, default false (soft-archive; indexed with WorldId) |
| `VoiceJson` | nvarchar(max), nullable — `{ tone, catchphrases[], mannerisms[] }` ([CharacterProfileContent.cs](../../src/Afsan.API/Features/CharacterProfileContent.cs)) |
| `TraitsJson` | nvarchar(max), nullable — six fixed 0–100 axes: introversion, caution, warmth, order, idealism, pride |
| `PublicMask` / `HiddenTruth` | max 2000, nullable |
| `ContinuityNote` | max 2000, nullable — story-studio scratchpad; written only by the quick-note PATCH (PUT leaves it unchanged); migration `CharacterContinuityNote` |
| `UpdatedAt` | DateTimeOffset |
| `Version` | SQL `rowversion` concurrency token |

Shared lore mapping: [AfsanDbContext.ConfigureLore](../../src/Afsan.Infrastructure/Persistence/AfsanDbContext.cs).

Introduced in migration `CharactersAndFactions`; `ArcJson` in `CharacterArc`; profile fields (`Subtitle`, avatar, content/attributes) via later lore-profile / connected-lore migrations; status / tier / archive / voice / traits / mask in `CharacterDepth`.

Migrations are applied only when the API runs with `--migrate` (`Program.cs`), not on normal startup.

### Related entities (not columns on Character)

| Entity | Role |
| --- | --- |
| `FactionMembership` | composite PK `(CharacterId, FactionId)`; `Role` max 160; character delete cascades memberships |
| `ChapterCharacterArc` | per-chapter cast / emotional beat for a character (see below) |
| `Chapter.PovCharacterId` | optional POV link; SetNull when character deleted |
| `EntityRelation` / `EntityMention` | connected lore edges and `@` / body mentions targeting Character |
| `ChapterSummary.CharacterArcsJson` | AI summary payload that can sync into cast rows |

### `ChapterCharacterArc` ([ChapterCharacterArc.cs](../../src/Afsan.Domain/Entities/ChapterCharacterArc.cs))

Per story-chapter appearance. Soft-active (`IsActive`). Unique active row per `(ChapterId, CharacterId)`.

| Field | Values / notes |
| --- | --- |
| `Role` | `pov` \| `present` \| `mentioned` (check constraint) |
| `EmotionalState` | free text |
| `ArcNote` | free text |
| `Source` | `auto` \| `ai` \| `manual` (check constraint) |
| FK | Character Restrict (delete character must remove arcs first); Chapter / Story / World Restrict |

This is **chapter cast state**, separate from character-level `ArcJson` (ghost / lie / want / truth / need / milestones).

### Character-level arc JSON (`ArcJson`)

DTO ([CharacterArcContent.cs](../../src/Afsan.API/Features/CharacterArcContent.cs)):

`arcType` ∈ `Positive` \| `Negative` \| `Flat` \| null, plus optional strings:

- Core: `ghost`, `lie`, `want`, `truth`, `need`
- Milestones: `startingState`, `turningPoint`, `climaxChoice`, `endingState`

PATCH merges fields into existing JSON; create/update PUT can replace via `characterArc` on the write body.

---

## API surface

All under `/api/worlds/{worldId}` unless noted. Ownership checked; stale `Version` / `If-Match` → conflict.

### Lore CRUD ([LoreEndpoints.cs](../../src/Afsan.API/Features/LoreEndpoints.cs))

| Method | Path | Behavior |
| --- | --- | --- |
| GET | `/characters` | Roster (archived included, flagged): id, name, aliases, summary, subtitle, avatarUrl, status, tier, isArchived, homePlaceId/Name, factions[{id,name,role}], appearanceCount, arcType, completenessScore / completenessTier / completenessMissing[] |
| POST | `/characters` | Create + memberships + content/attributes + optional arc + status/tier/voice/traits/publicMask/hiddenTruth |
| GET | `/characters/{id}` | Full profile: notes, version, location, memberships, characterArc, avatar, contentJson, attributesJson, relations, mentionedIn, appearances, status, tier, isArchived, voice, traits, publicMask, hiddenTruth |
| PUT | `/characters/{id}` | Full update (optimistic concurrency); syncs memberships. Depth fields: omitted/null string = unchanged, `""` clears; omitted JSON = unchanged, `null` clears |
| PATCH | `/characters/{id}` | Arc-only: `{ version, characterArc }` → `{ version, characterArc }` |
| PATCH | `/characters/{id}/archive` | `{ version, isArchived }` → `{ version, isArchived }` |
| PATCH | `/characters/{id}/quick-note` | Story-studio quick update: `{ version, continuityNote?, status? }` → `{ version, continuityNote, status }`. Null = unchanged, `""` clears the note; at least one field required; stale version → 409 |

`appearanceCount` uses the dossier definition (distinct active chapters via active cast row ∪ POV ∪ chapter `@`-mention). Completeness ([CharacterCompleteness.cs](../../src/Afsan.API/Features/CharacterCompleteness.cs)) weights: avatar 10, subtitle 10, summary 10, story ≥ 30 words 10, home 5, faction 5, ≥ 3 filled attributes 10, voice 10, ≥ 3 traits 10, arc type + 3 pillars 10, mask/truth 5, appearance 5. Tiers: `<40 Sketch`, `<70 FleshedOut`, `<90 Living`, else `Complete`. The client checklist in `characterRosterData.ts` mirrors these weights.
| DELETE | `/characters/{id}` | Requires `If-Match`; removes connected lore, all chapter cast rows, then character |

Write validation (shared with factions where applicable):

- Name required (trimmed, ValidName); aliases ≤ 20; summary/subtitle ≤ 500; notes ≤ 16000.
- Memberships ≤ 100; roles ≤ 160; place and factions must belong to the same world.
- Invalid arc → Farsi bad-request message.

Avatar upload is via connected-lore entity avatar endpoint (used from [LoreProfile.tsx](../../frontend/src/LoreProfile.tsx)), not the lore write body.

### Character Codex dossier ([CharacterDossierEndpoints.cs](../../src/Afsan.API/Features/CharacterDossierEndpoints.cs))

`GET /characters/{characterId}/dossier?chapterId=`

Aggregated read for the story studio sheet:

- Identity: name, aliases, avatar, roleOrTitle (`Subtitle`), shortBio (`Summary`), fullDescription (`ContentJson` text or Notes), attributes, home place.
- Factions + semantic relations (with direction).
- If `chapterId` given: `currentChapterArc` (now with the cast row's `version`), `lastSeen` (previous appearance in same story, now with `role`), and `relationToPov` (`{ povId, povName, povAvatarUrl, labels[{relationLabel, direction}] }` when the chapter has a POV other than this character that shares a semantic relation with them; otherwise null).
- Memory fields: `version`, `status`, `tier`, `continuityNote`, `characterArc` (`ArcJson`), `voice`, `publicMask`, `hiddenTruth`.
- `appearances` across stories (cast rows ∪ POV ∪ chapter mentions), `appearanceCount`.

### Chapter cast & story matrix ([ChapterArcEndpoints.cs](../../src/Afsan.API/Features/ChapterArcEndpoints.cs))

| Method | Path | Behavior |
| --- | --- | --- |
| GET | `/chapters/{chapterId}/cast` | Active cast + scene relations between cast characters; may run text scan first |
| PUT | `/chapters/{chapterId}/cast/{characterId}` | Upsert role / emotion / note (manual source when edited) |
| DELETE | `/chapters/{chapterId}/cast/{characterId}` | Soft-remove (keeps row inactive so auto-scan will not re-add) |
| GET | `/stories/{storyId}/character-arcs` | Matrix: chapters × characters with role / emotion / note + gap counts |

Cast sync on chapter save ([ChapterCastSync.cs](../../src/Afsan.API/Features/ChapterCastSync.cs)):

1. POV → ensure `pov` row (respects manual).
2. `@` mentions of characters → `present` if missing.
3. Plain-text name/alias scan ([CharacterTextScanner.cs](../../src/Afsan.Infrastructure/Lore/CharacterTextScanner.cs)) → `present`, **skipping** characters previously soft-removed from this chapter.
4. AI summary arcs can upsert emotion/note with source `ai`.

### Other consumers

- Story chapter cards include resolved `pov` entity.
- AI chapter summary / image ideas include POV name in prompts.
- AI lore extraction can insert new `Character` rows.
- World context builder includes characters for continuity / contradiction checks.
- Lore boards / connected lore / publications resolve Character as entity type 2.

---

## Frontend inventory

### World bible UI

| File | Role |
| --- | --- |
| [WorldNavigation.tsx](../../frontend/src/WorldNavigation.tsx) | Tab **شخصیت‌ها** |
| [WorldWorkspace.tsx](../../frontend/src/WorldWorkspace.tsx) | Hosts `WorldLore` for `characters` / `factions`; deep-link `entry` |
| [WorldLore.tsx](../../frontend/src/WorldLore.tsx) | Full-width roster when nothing is open; split list + detail + create/edit form; memberships; archive/restore; CharacterArc launcher |
| [CharacterRoster.tsx](../../frontend/src/CharacterRoster.tsx) | Card gallery / table toggle (`afsan.characters.view`), facet pills, completeness ring + checklist tooltip |
| [CharacterDepth.tsx](../../frontend/src/CharacterDepth.tsx) | Trait bars + radar, voice editor/view, public mask vs hidden truth |
| [characterRosterData.ts](../../frontend/src/characterRosterData.ts) + [characterRoster.css](../../frontend/src/characterRoster.css) | Types, Persian labels, trait axes, attribute templates, `filterRoster` (unit-tested) |
| [LoreProfile.tsx](../../frontend/src/LoreProfile.tsx) | Avatar, TipTap story, custom attributes (optional one-click templates), connections chrome |
| [CharacterArc.tsx](../../frontend/src/CharacterArc.tsx) + [characterArc.css](../../frontend/src/characterArc.css) | Farsi arc dialog (Positive/Negative/Flat + pillars + milestones); uses `useActionDialog` for discard |

### Story studio character UX

| File | Role |
| --- | --- |
| [characters.ts](../../frontend/src/characters.ts) | `listCharacters`, `getCharacterDossier` + shared dossier cache (`cachedDossier` / `invalidateDossier`), `patchCharacterQuickNote`, `createQuickCharacter`, shared types |
| [chapterArcs.ts](../../frontend/src/chapterArcs.ts) | Cast / matrix API client + role labels |
| [characterMatcher.ts](../../frontend/src/characterMatcher.ts) | Persian-safe name/alias matching (unit-tested) |
| [CharacterHighlighter.ts](../../frontend/src/CharacterHighlighter.ts) | TipTap decorations only — does **not** mutate manuscript JSON |
| [CharacterHoverCard.tsx](../../frontend/src/CharacterHoverCard.tsx) | Hover peek over highlighted names |
| [CharacterCodexModal.tsx](../../frontend/src/CharacterCodexModal.tsx) | Draggable / pinnable Codex (not a blocking `<dialog>`); tabs overview / relations / timeline |
| [ChapterCastPanel.tsx](../../frontend/src/ChapterCastPanel.tsx) | Edit chapter cast; expand peek from GET character |
| [StoryArcMatrix.tsx](../../frontend/src/StoryArcMatrix.tsx) | Story-wide presence matrix |
| [LoreEditor.tsx](../../frontend/src/LoreEditor.tsx) | Wires highlighter + hover + open Codex |
| [WorldStories.tsx](../../frontend/src/WorldStories.tsx) | Loads character list; hosts Codex / cast / matrix |

Codex localStorage: `afsan.codex.pos`, `afsan.codex.pinned`. Footer link opens bible edit in a new tab: `worldPath(world, 'characters', id)`.

### Supporting / adjacent

- [connectedLore.ts](../../frontend/src/connectedLore.ts) — entity type 2, search, open entity.
- [LoreQuickPeek.tsx](../../frontend/src/LoreQuickPeek.tsx), boards, events, dashboard, command palette — open or list characters.
- Styles: character hover / Codex / cast / matrix live mainly in [worldPages.css](../../frontend/src/worldPages.css) and `characterArc.css`.

---

## Data flow (mental model)

```
World bible Character row
  ├── ArcJson          → life-story arc editor (PATCH/PUT)
  ├── Attributes/Content/Avatar/Home/Memberships
  └── used by
        ├── TipTap highlighter + hover + Codex (dossier GET)
        ├── Chapter.PovCharacterId
        └── ChapterCharacterArc (cast) ← auto / AI / manual
              ├── chapter cast panel
              ├── Codex currentChapterArc / appearances
              └── story character-arcs matrix
```

Two different “arcs”:

1. **Character arc** (`Characters.ArcJson`) — whole-story transformative beat sheet.
2. **Chapter character arc** (`ChapterCharacterArcs`) — who is in this chapter and how they feel / what changed *here*.

---

## Smoke / tests

| Artifact | Covers |
| --- | --- |
| [characterMatcher.test.ts](../../frontend/src/characterMatcher.test.ts) | Persian folding, boundaries, longest match |
| [tests/character_dossier_smoke.py](../../tests/character_dossier_smoke.py) | Plain-text cast recognition + dossier aggregation |
| [tests/character_delete_smoke.py](../../tests/character_delete_smoke.py) | Delete with cast / POV cleanup |
| [tests/character_roster_smoke.py](../../tests/character_roster_smoke.py) | Roster enrichment, completeness, depth validation / PUT semantics, archive |
| [characterRosterData.test.ts](../../frontend/src/characterRosterData.test.ts) | Roster facets, attribute templates, trait counting |
| [characters.test.ts](../../frontend/src/characters.test.ts) | Shared dossier cache, quick-create and quick-note client calls |

`character_dossier_smoke.py` also covers the Phase 2 dossier fields, `relationToPov`, the quick-note PATCH (validation, 409, clear) and cast-row versioning.

---

## Current limits relevant to improvements

- **Archive is UI-level only** — archived characters are hidden from the bible roster by default but still highlighted / cast-scanned in the story studio (continuity). DELETE is still a hard delete.
- **Aliases claim is first-wins globally in a world** for text recognition — two characters cannot both “own” the same normalized name/alias for highlighting/cast scan.
- **Codex edits only story-studio memory** — current-chapter cast row, status and continuity note. Identity, attributes, factions and the character arc itself still go through the bible tab (the قطب‌نمای قوس tab is read-only with a link out). The POV role stays locked (it comes from the chapter).
- **Continuity note autosave** flushes on pause (~0.9 s) and blur; closing the Codex with Escape inside that window can drop the last keystrokes.
- **Avatar Studio (Phase 3)** — `CharacterAvatarStudioModal.tsx` (launched from the character header actions in `WorldLore.tsx` and roster cards) drafts a prompt via `POST /characters/{id}/avatar/draft-prompt` (LLM router + lore, returns prompt + five chips), generates a 1:1 portrait via `POST …/avatar/generate` (`SceneIllustrator`, daily limit = `Ai:DailyLimit`, 503 when no image provider), and keeps a lookbook in `CharacterAvatars` (`GET/POST …/avatar/history`, `…/history/{avatarId}/file|activate`, `PATCH` label, `DELETE`; active portrait cannot be deleted). Activating sets `Character.AvatarUrl`. Legacy uploads also enter the lookbook; character delete removes lookbook rows and files. `World.DefaultArtStyle` (set via `PUT /worlds/{id}`; null = unchanged, `""` clears) preselects the style. Crop is client-side (`AvatarCropper.tsx`, `cropAvatar.ts`, JPEG ≤768px). Image generation can't be faked in tests (provider URLs are hard-coded), so `tests/character_avatar_smoke.py` covers everything except a real generation.
- **Attributes** are free-form key/value (≤ 30 in UI); built-in one-click templates only append keys — no typed schema / per-world templates.
- **Faction membership** is edited only on the character form; faction detail is read-only for members.
- **Chapter soft-remove** prevents auto re-add from text scan for that chapter; re-adding is manual.
- **POV role** in cast UI is not toggled like present/mentioned (POV comes from chapter meta).
- **Character-level ArcJson** is shown read-only in the Codex arc tab; it is still edited only in the bible CharacterArc UI. The cast panel does not show it.
- **Search in bible** is client-side over the list payload (name/aliases via world entry matcher), not a server search index.

---

## Key source map

| Layer | Paths |
| --- | --- |
| Domain | `src/Afsan.Domain/Entities/Character.cs`, `ChapterCharacterArc.cs`, `FactionMembership.cs`, `WorldEntityType.cs` (`ILoreContent`) |
| Persistence | `AfsanDbContext` Characters / FactionMemberships / ChapterCharacterArcs; migrations `CharactersAndFactions`, `CharacterArc`, `ChapterCharacterArc` |
| API | `LoreEndpoints`, `CharacterArcContent`, `CharacterDossierEndpoints`, `ChapterArcEndpoints`, `ChapterCastSync`, `CharacterTextScanner` |
| UI bible | `WorldLore`, `CharacterArc`, `LoreProfile` |
| UI stories | `WorldStories`, `characters.ts`, `chapterArcs.ts`, `CharacterHighlighter`, `characterMatcher`, `CharacterHoverCard`, `CharacterCodexModal`, `ChapterCastPanel`, `StoryArcMatrix` |

Wiring in API startup: `MapLore()`, `MapChapterArcs()`, `MapCharacterDossier()` in [Program.cs](../../src/Afsan.API/Program.cs).
