# Afsan 0.1.0-rc.1 release decision

**GO for the desktop guest and free-account release candidate.** Verified on Windows with desktop Chrome, Kestrel HTTPS, and local SQL Server on 23 November 2026. The publication is framework-dependent and requires the .NET 9 ASP.NET Core runtime. Production deployment is a separate decision.

## Candidate identity

The tested publication is archived at `.tools/Afsan-0.1.0-rc.1.zip`. Its SHA-256 is `4B74EE38E3F29470FDAAE2ACDF4C71B744C79C5D61FBC3DC970C5AD23E9B434C`. Apply the accompanying [migration script](migrations.sql), SHA-256 `0FC5A90189D21BD0E4DA55E98A5F06979507500465937F7122238B983D2138FA`. The workspace had no Git revision. The archive hash identifies the tested binary and frontend together.

## Verification

- A clean installation from the frontend lockfile, TypeScript and Vite production build, and all 41 frontend tests passed. The Release solution built with zero warnings and errors. Vite reported a main JavaScript chunk over 500 kB before gzip.
- The deployment SQL now includes the ninth migration, `TreasureChronicleStyles`. Two applications to a fresh database yielded nine migration entries, one template, one asset pack, 76 assets and three plans. The eight-to-nine upgrade preserved an edited user scene, which opened in the browser library. A checksum backup of the eight-migration database restored into a separate database. The previous local Debug API binary returned ready and served its template against the restored database. That binary was the available rollback stand-in.
- Under Production settings, an undersized JWT key failed startup. A valid key started the API with zero seeded admin accounts in the fixture. Swagger JSON returned 404. A foreign origin received no CORS grant. Taking the isolated database offline made readiness return 503. Bringing it online restored 200 without restarting the process.
- Chrome loaded the editor, API and all 76 asset URLs from the same HTTPS origin. Guest checks covered coastline addition and erasure, biome painting, a Persian label, undo, redo, refresh recovery and creating a fresh map. Persian fonts loaded, and pointer placement at two zoom levels matched saved document coordinates within three document pixels. A registered user saved, signed out, signed back in, reopened the map and created a copy. A second tab received 409 on a stale update. The library retained the first tab’s newer title.
- The development API smoke suite passed against AfsanFantasy using Windows authentication and removed its fixture accounts. It covered wrong passwords, ownership, map quotas under concurrency, invalid scenes, version conflicts, export limits and paid subscription expiry.
- A browser export exposed a one-pixel discrepancy between the intended size and the rasterized canvas. The fix and regression test preserve rounded dimensions. The downloaded PNG and JPG measured 2048 × 1229 pixels. Poppler rendered the single-page PDF at 491.52 × 294.96 points, corresponding to those dimensions at 300 DPI. The editor and all three exports showed matching coastlines, Persian labels, stamps and hidden paths. Guest exports had a watermark and no grid. The paid fixture downloaded a hex-grid PNG without the watermark.
- All three illustration providers reported unavailable with credentials unset. Guest and account editing and exports passed with that configuration. Live generation and payments are outside this candidate.

## Rollback and evidence

Follow the [build, startup and rollback instructions](../README.md#release-candidate-010-rc1). Preserve the actual previous application bundle and its database backup for each deployment. The local development certificate was used for the rehearsal. The production hostname, TLS chain, service identity and infrastructure remain deployment-specific.

The rehearsal databases have prefix `AfsanRC_af4a1fea06d7`. Local screenshots, downloaded files and browser verification code are under `.tools/rc1/browser`. The API smoke run used the separate designated development database.

