# Afsan — Farsi fantasy map builder

.NET 9 / EF Core 9 / SQL Server, organized as Domain → Application → Infrastructure → API. The installed .NET 10 SDK can build the net9.0 targets; running requires the .NET 9 runtime.

## Release candidate 0.1.0-rc.1

Build from the repository root with PowerShell, a .NET SDK supporting net9.0, the .NET 9 runtime, Node.js and npm. Use an empty output directory for each release.

```powershell
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
npm.cmd ci --prefix frontend --no-audit
npm.cmd test --prefix frontend
npm.cmd run build --prefix frontend
dotnet build Afsan.sln -c Release -m:1 -p:Version=0.1.0-rc.1
dotnet publish src/Afsan.API -c Release --no-build -p:Version=0.1.0-rc.1 -o .tools/release-0.1.0-rc.1
Copy-Item frontend/dist/* .tools/release-0.1.0-rc.1/wwwroot -Recurse -Force
```

Provision an empty SQL Server database for a first installation. Before upgrading an existing installation, retain the deployed application bundle and take a checksum-verified database backup. Apply the idempotent script to the intended database using an account with migration privileges.

```powershell
sqlcmd -S $sqlServer -d $database -E -I -b -f 65001 -i docs/migrations.sql
```

Supply the service account with `ConnectionStrings__Afsan` and `Jwt__SigningKey` through the deployment secret store. Generate at least 32 random bytes for the signing secret and retain it across restarts. Configure a trusted HTTPS certificate for Kestrel, using `ASPNETCORE_Kestrel__Certificates__Default__Path` and its password setting where required. A local HTTPS development certificate suffices for rehearsal. Leave illustration provider credentials unset for the guest/free release.

```powershell
Set-Location .tools/release-0.1.0-rc.1
$env:ASPNETCORE_ENVIRONMENT = 'Production'
$env:ASPNETCORE_URLS = 'https://localhost:15443'
dotnet Afsan.API.dll
```

Open the origin root for the editor. Probe `/health/live` for process health and `/health/ready` for database connectivity. The app serves the compiled client, stamps, and fonts from its published `wwwroot`. Production startup skips development admin creation. Check existing administrator accounts before promoting a database previously used in Development.

For rollback, pause writes, retain the failed database, restore the pre-upgrade backup into a separate database, and point the previous bundle at the restored database. Verify readiness, sign-in, and an existing map before switching traffic. Reconcile any writes accepted after the backup before reopening writes.

See [candidate verification and release decision](docs/release-0.1.0-rc.1.md).

## Run locally (PowerShell)

```powershell
dotnet restore Afsan.sln
dotnet build Afsan.sln
dotnet tool restore
SqlLocalDB start MSSQLLocalDB
dotnet run --project src/Afsan.API -- --migrate
dotnet run --project src/Afsan.API -- --urls http://localhost:5080
```

The default connection uses Windows authentication with LocalDB and creates a database named `Afsan`. For another SQL Server, set `ConnectionStrings__Afsan` in the environment. Do not commit passwords. Production connections should validate the server certificate. Migrations are explicit, rather than applied on every web startup.

## Database deployment

```powershell
dotnet ef database update --project src/Afsan.Infrastructure --startup-project src/Afsan.API
dotnet ef migrations has-pending-model-changes --project src/Afsan.Infrastructure --startup-project src/Afsan.API
```

`docs/migrations.sql` is the generated idempotent deployment script. Seed data is included in the initial migration, so applying it twice does not duplicate records. Prices and limits are initial product configuration in toman, editable before launch.

Eight tables include Unicode columns, foreign keys, restricted deletes, contact uniqueness, JSON validity and ownership constraints, subscription dates, and positive dimensions/limits. Templates have no owner; ordinary maps require one. In Development the API seeds a local admin from `SeedAdmin` in `appsettings.json` (`admin@afsan.local` / `AfsanAdmin123!`) with the جهان‌ساز plan; set `SeedAdmin:Enabled` to `false` outside local development.

## Read endpoints

- `GET /health/live`: process health.
- `GET /health/ready`: SQL connectivity (503 when unavailable).
- `GET /api/plans`: three seeded subscription plans.
- `GET /api/templates`: the complete starter map JSON.
- `GET /api/assets`: ten starter assets; their SVG URLs are served under `/assets/starter/`.

`docs/starter-map.json` documents version 1 of the editable scene: six layer descriptors, two landmasses, coastline depth styling, biome paint, river and trade route, sorted-render-ready stamps, and six Persian labels. Coordinates are canvas coordinates; future rendering must await Persian fonts and apply RTL text direction. Stamp `assetId` values refer to SVG filename stems in the starter pack.

`IPaymentGateway` defines creation and verification contracts in Application. A provider, authentication, account mutation endpoints, atomic map-limit enforcement, and export authorization belong to Step 5. The interactive Konva canvas and client export engine belong to Steps 3–4.

EF migration guidance: https://learn.microsoft.com/en-us/ef/core/managing-schemas/migrations/applying

## Step 2 — RTL frontend shell

```powershell
cd frontend
npm ci
npm run dev
npm run build
npm test
```

Open the URL printed by Vite (usually http://127.0.0.1:5173). React 19, strict TypeScript, Tailwind 4, and Zustand power a Farsi-first shell with the inspector on the right. The page bundles Vazirmatn, Lalezar, and Noto Naskh Arabic locally, preloads the fonts, and waits for `document.fonts.ready` before rendering.

The shell uses the versioned starter map from `docs/starter-map.json` and locally served starter SVG assets, so it runs without SQL Server. The SVG map is a shell preview; Step 3 will replace it with the interactive six-layer Konva stage. The tool buttons select editor state; drawing is introduced in Step 3. Layer visibility and opacity already affect the preview. Lock settings are stored for the future drawing tools.

Map renaming and layer changes have undo/redo (Ctrl/Cmd+Z, Ctrl+Y or Ctrl/Cmd+Shift+Z). Typing fields keep native text undo. History retains up to 100 document snapshots and clears redo on a divergent edit. Zoom and brush radius are session settings outside document history. All edits are currently in memory and reset on refresh; account persistence is Step 5. Vite proxies `/api` to the local backend on port 5080 when API integration is added.

Frontend setup follows [Vite](https://vite.dev/guide/), [Tailwind's Vite integration](https://tailwindcss.com/docs/installation/using-vite), and [Zustand's typed store API](https://zustand.docs.pmnd.rs/reference/apis/create).

## Local SQL Server configuration

This checkout now targets `Server=.;Database=AfsanFantasy`. The existing `Afsan` database uses another application's schema and has been preserved. The SQL login connection is stored in .NET user secrets for this API, not in source. Run the API in Development to load it:

```powershell
$env:ASPNETCORE_ENVIRONMENT = 'Development'
dotnet run --project src/Afsan.API -- --urls http://localhost:5080
```

For EF CLI migrations, provide `ConnectionStrings__Afsan` through your local environment when SQL authentication is required. The design-time factory now respects that variable first and otherwise reads the project's appsettings connection instead of silently using LocalDB. The checked-in connection uses Windows authentication as a password-free fallback.

## Step 3 — interactive Konva editor

The map now renders through six Konva layers. The ocean has a depth gradient and waves; the combined land silhouette produces shallows, shore highlights, and a cliff shadow. Biomes are composited against the same land mask, including erased bays.

- **Land**: drag to add land, select erase to cut bays, and toggle organic coastline jitter.
- **Biome**: choose grassland, desert, snow, forest, or volcanic terrain and paint. Paint stays within the land silhouette.
- **Stamps**: choose an asset in the library and drag to scatter, with spacing, scale, and rotation variation. Foreground order follows the stamps' bottom edges.
- **Select**: drag stamps to reposition them.
- **Paths**: choose river, road, or border; click to add points and press Enter to commit, or Escape to cancel. Rivers use smooth sampled splines with tapered width and highlights; roads and borders are dashed.

Each brush gesture creates one history entry. Hidden/locked target layers reject drawing. Zoom uses document coordinates, pointer capture keeps strokes continuous outside the canvas, and pointer cancellation discards the preview. Paint remains editable vector stroke data in the document; its raster masks are regenerated for display. Detailed Persian label editing, curved labels, and exports remain Step 4. Changes are still session-only until Step 5 persistence.

## Step 4 — labels, onboarding, and exports

On load, the frontend requests `/api/templates` through Vite's `/api` proxy. It validates the scene version and required layers, and only replaces the initial bundled scene if editing has not begun. If the API is unavailable, the bundled template remains usable and the status explains the fallback. Starter SVGs are always served locally, independently of the API.

Choose **نوشته** to add labels by clicking the canvas, select an existing label on the canvas or in the inspector, drag it, or edit its text, font, size, fill, halo, and arch. Hidden or locked label layers reject changes. Straight labels use Konva's RTL native text. Curved labels warp a complete browser-shaped RTL run rather than drawing separate glyphs, preserving Persian joining and mixed-script ordering. This intentionally avoids TextPath's documented Arabic shaping limitation: https://konvajs.org/api/Konva.TextPath.html

**دریافت نقشه** exports PNG, JPG, or an RGB raster PDF. Output size is independent of viewport zoom. A temporary cloned stage excludes drawing guides, waits for fonts and images, composites a paper backdrop for transparent regions, and adds the guest watermark. Free output is capped at 2048 pixels on the long edge. The square/hex grid renderer is implemented, but those controls stay disabled for the guest plan, matching the seeded free plan. Server-enforced plan selection and authorization remain Step 5; current client policy is not a security boundary.

PDF page size is calculated from the image pixels at 300 DPI. This is an image-based PDF suitable for ordinary printing, not a CMYK/PDF-X prepress deliverable. Terrain masks and shaped curved labels are raster sources, while straight text and paths render from their canvas primitives. Very large-format, press-certified output would need a separate export pipeline.

Verification includes automated history, spline/brush geometry, template validation, export resolution/plan policy, and PDF page-size tests. Browser smoke testing verified that local stamps render, label properties open, and PNG download reaches its success state. PDF generation and page dimensions are tested programmatically; a downloaded PDF has not received visual print QA.

## Step 5 — accounts, saved maps, and plan enforcement

The editor now includes email registration/login, a map library, save, save-as-copy, open, and delete controls. A confirmation precedes deletion or replacing unsaved edits. Every saved map belongs to its authenticated account. The API does not accept client ownership or template flags. SQL row versions prevent lost updates: stale saves/deletes return 409 instead of overwriting newer data.

Authentication uses ASP.NET Identity password hashing and 14-day signed JWTs with validated issuer, audience, algorithm, signature, and expiry. The browser keeps the token and open-map identity in `localStorage` (`afsan.account.v1`) and revalidates through `/api/me` on load, so refresh no longer forces login or creates a duplicate map on save. Logout clears that storage; an already issued token remains valid until expiry. Authentication endpoints are limited to 10 requests per IP per minute. Deploy behind HTTPS. Email verification, password recovery, refresh tokens, and a paid checkout are not included in this foundation.

The local JWT signing key is generated in .NET user secrets alongside the existing SQL login. For another environment, set `Jwt__SigningKey` to at least 32 random bytes and configure `ConnectionStrings__Afsan`; optional `Jwt__Issuer` and `Jwt__Audience` default to `Afsan` and `Afsan.Editor`. Never commit signing keys. Use `ASPNETCORE_ENVIRONMENT=Development` locally to load development secrets.

The `MapConcurrency` migration adds the SQL rowversion column and has been applied to `AfsanFantasy`. The generated idempotent deployment script includes both migrations.

Authenticated routes:

- `POST /api/auth/register`: email, displayName, password (12–128 characters).
- `POST /api/auth/login`: email and password; returns accessToken, expiresAt, user.
- `GET /api/me`: current account and live plan capabilities.
- `GET/POST /api/maps`: list owned maps or create one.
- `GET/PUT/DELETE /api/maps/{id}`: ownership-scoped CRUD. PUT requires the current `version` in the body; DELETE requires it in `If-Match`.
- `POST /api/maps/{id}/exports/authorize`: format, resolution, grid; validates ownership and current subscription and returns export capabilities.

Account details, map creation, and export authorization resolve the current active subscription and fall back to the seeded free plan. Map creation checks the quota inside a serializable transaction with a per-user SQL update lock, so concurrent requests cannot exceed it. Map updates remain allowed when a user reaches the quota. Export authorization rejects unsupported formats, excessive resolution, and unauthorized grids. ExportLogs record approved export requests; they are not proof that a browser completed the download. Deleting a map removes its associated export logs in the same transaction.

Authenticated export saves the current scene, then asks the server for authorization before rendering. Guests retain the local watermarked demo. Since the requested export engine runs in the browser, a user controlling browser code can bypass client rendering restrictions or remove a watermark; tamper-resistant paid file delivery would require server-side rendering. The server does enforce map quotas, ownership, and export-authorization limits.

## Illustrated export

Signed-in users can turn the current map into a finished illustration. **نگاره** saves the map, sends a reference image of the canvas plus the title, place names, biomes, and routes to the selected image service, then shows the result for download. Generated files are stored for that account and removed when the illustration or its map is deleted. Guests can still download the editor render; illustration calls require an account because they spend the server's API quota. Each account can make eight illustrations in a rolling day, and three attempts in ten minutes. Change `Ai:DailyLimit` to adjust the daily cap.

Keys stay in user secrets or the environment, never in the browser. Leave them empty to hide that provider in the dialog.

```powershell
dotnet user-secrets set "Ai:OpenAi:ApiKey" "sk-..." --project src/Afsan.API
dotnet user-secrets set "Ai:Gemini:ApiKey" "..." --project src/Afsan.API
dotnet user-secrets set "Ai:Grok:ApiKey" "xai-..." --project src/Afsan.API
```

The same values can be supplied as `Ai__OpenAi__ApiKey`, `Ai__Gemini__ApiKey`, and `Ai__Grok__ApiKey`. Optional `Ai:OpenAi:Model` defaults to `gpt-image-2.6-sunburst` at medium quality, `Ai:Gemini:Model` defaults to `gemini-2.5-flash-image` at `1K`, and `Ai:Grok:Model` defaults to `grok-imagine-image-2.0` at `2k`. Files land in `src/Afsan.API/App_Data/illustrations` unless `Ai:StoragePath` is set. Apply the `MapIllustrations` migration before using the feature. Image calls can take a couple of minutes; the Vite dev proxy waits three minutes.

## World Encyclopedia

Signed-in authors can open **جهان‌ها** and switch between **نقشه‌ها** and **مکان‌ها**. The Maps view can create and open saved maps and assign them to a private world. In a place entry, choose **پیوند به نقشه** to link an existing map feature or place a new marker on the canvas. In the map inspector, select a label, stamp, or territory and choose **مکان در دفتر جهان** to work from the map instead. Open **نمایش روی نقشه** from the place entry to jump to a linked feature.

The world library is at `/worlds`. Each world has a management page at `/worlds/{id}` and an overview at `/worlds/{id}/dashboard`. The overview shows saved maps, places, characters, factions, and how they are linked. Its record links open the relevant section of the encyclopedia.

Open **نگاره** from the editor's shortcut sidebar. A generated or selected illustration stays on the canvas until **بازگشت به بوم**. The browser remembers the selection per account and map across reloads and fetches the saved image from the API.

Apply the `WorldEncyclopedia` migration before deploying this version. Existing maps start unassigned and retain their editable scenes. Place notes and links are stored with the account. An editable map file carries the scene, and a saved map copy starts with its own links empty.

### Characters and factions

Open **شخصیت‌ها** or **گروه‌ها** in the World Encyclopedia. Add profiles with names, aliases, short descriptions, and notes. In a character profile, choose a home place and add faction memberships with optional roles. In a faction profile, choose its base place and follow the links to its members. Place profiles list the characters who live there and the factions based there, alongside the existing map links.

Apply the `CharactersAndFactions` migration before deploying this feature. It adds dedicated tables for characters, factions, and memberships. Deleting a place clears the affected home or base links. Deleting a character or faction removes its memberships and keeps the profiles at the other end.

### Connected Lore

Places, characters, and factions can have private avatars, summaries, rich text, and custom attributes. Edit a profile and type **@** in **شرح و داستان** to link a same-world place, character, faction, or map. The target profile lists incoming mentions under **ارجاع‌ها**. Use **روابط** for explicit relationships with a label and direction. Home, membership, and map-marker links continue to use their existing controls.

Apply the `ConnectedLore` migration before running the updated API. It widens the existing character and faction summaries, adds the profile fields, and creates the indexed relations and mentions tables. Avatars use the existing private image storage and are served only to the world owner.

```powershell
dotnet tool run dotnet-ef database update ConnectedLore --project src/Afsan.Infrastructure --startup-project src/Afsan.API
```

### AI Lore Co-Pilot

Generate and review lore drafts from selected chapter text or the entire chapter. Run **بررسی تناقض‌ها** on a saved chapter to compare it with established canon, or open **دستیار هوش مصنوعی** to ask about the world and follow citations to its entries. The extraction review can reuse a matching entry in approved relations and creates new canon only after **ثبت موارد انتخاب‌شده**.

Set `Ai:Completion:BaseUrl` to the provider's API root, including its version path if applicable, and set `Ai:Completion:Model` to a model served by that endpoint. Afsan sends chat context and chapter text to the configured endpoint. For a local OpenAI-compatible Ollama endpoint, use `http://localhost:11434/v1` and the name of a model installed locally. Set `Ai:Completion:ApiKey` through user secrets or `Ai__Completion__ApiKey` in the server environment when the provider requires a key. `Ai:Completion:Temperature` defaults to `0.2` and `Ai:Completion:MaxContextChars` defaults to `16000`.

Apply the included migration before opening Phase 6 features.

```powershell
dotnet tool run dotnet-ef database update Phase6AiLoreCopilot --project src/Afsan.Infrastructure --startup-project src/Afsan.API
```

After building the solution, run `python tests/ai_lore_smoke.py` to test against a loopback completion stub and a new `AfsanPhase6Test_*` fixture database. The script uses Windows authentication on the local SQL Server instance by default and prints the fixture database name for inspection.

### World calendars, exports, and reader links

Open **تقویم جهان** to configure fantasy eras and months. When editing a timeline event, choose the world calendar to calculate its display date and chronology. Existing manual dates are supported.

Use **خروجی** in a story for PDF, DOCX, and Markdown manuscripts. Use **خروجی دفتر جهان** for a PDF or Markdown ZIP of selected lore sections. For PDF downloads, install Chromium for the server account after building. For a Release build, substitute `Release` for `Debug`. Server deployments can also set `AFSAN_CHROMIUM_PATH` to a compatible Chromium executable.

```powershell
pwsh -File src/Afsan.API/bin/Debug/net9.0/playwright.ps1 install chromium
```

Use **اشتراک‌گذاری** to create a reader link, select its published sections, and optionally require a password. Only final chapters can be published. Readers can tighten chapter or timeline limits in **سپر اسپویلر**. A chapter limit uses the latest event linked from the allowed chapters as its timeline limit. If no such chapter has a linked event, the timeline is hidden.

Apply the included migration before using Phase 7.

```powershell
dotnet tool run dotnet-ef database update Phase7CalendarExportsReaderPortal --project src/Afsan.Infrastructure --startup-project src/Afsan.API
```

Run `python tests/phase7_smoke.py` after a Debug build and Chromium installation to verify calendar behavior, public access, and export formats against an isolated local SQL Server database.

## Verification

```powershell
npm test --prefix frontend
npm run build --prefix frontend
dotnet build Afsan.sln
```

`tests/api_smoke.py` targets an API running in Development on port 5090 and the local `AfsanFantasy` SQL Server database. Set `AFSAN_TEST_URL` and `AFSAN_TEST_DB` together to use an isolated local database configured for the test API. The harness creates and removes fixture accounts and uses `sqlcmd` with Windows authentication by default, or the local SQL test login when `SQLCMDPASSWORD` is supplied. It covers account and map behavior, world assignment, place ownership, stale writes, and link behavior when maps are copied or deleted. Run it against local test data.

18 frontend tests pass. The SQL integration suite passes with fixture cleanup, and browser testing verified sign-up and saving a starter map to the account library.

## Organic 2.5D landmass upgrade

`frontend/src/components/canvas/Landmass25DLayer.tsx` replaces the previous flat terrain image with seeded organic brush silhouettes, three concentric shallows/highlight passes, 12px/6px cliff extrusion, a vertical land gradient, parchment grain, and an ocean vignette. The supplied rendering approach is adapted to retain separate ocean and land layer visibility/opacity. Parchment is clipped back to the land mask after blending so erased water does not receive an opaque fill. Its grain is deterministic to avoid shimmer between edits and exports.

Use **خشکی** and select add/erase. **اندازه قلم‌مو** ranges from 15–120; **زبری ساحل** ranges from 0–0.45. Turning off natural coastlines uses zero roughness. Pointer positions are mapped through the inverse absolute stage transform, accounting for zoom and stage translation. Each gesture commits one seeded `document.landmassStrokes` entry to history and saved map JSON. `activeLandmassStroke` stays transient in Zustand until release and is discarded on cancellation.

Biome clipping shares the same combined silhouette, including active strokes, legacy polygons/paint, and erased bays. Existing saved maps keep their geometry; new land edits use the organic stroke format. Both the bundled starter and the SQL Server template now define their islands with `landmassStrokes`. The `OrganicStarterLandmass` data migration updates only the seeded map's JSON; user-owned maps are not rewritten.

Verification: zero TypeScript build errors, .NET build success, 24 passing frontend tests (including real offscreen pixel tests for mask continuity, erased bays, clipped biomes, stable seeds, and transient previews). Browser checks verified add, erase, and undo with raised coast rendering. The SQL template migration is applied in AfsanFantasy and its two organic starter strokes are verified.

