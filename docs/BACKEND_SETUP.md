# Backend Setup

JunkBot uses Supabase for PostgreSQL, authentication, and private object storage.

## Create the project
1. Create a Supabase project.
2. Run the SQL migrations in order, through the latest migration in `supabase/migrations/`, including 0025 for the expanded Minecraft Bedrock catalog taxonomy and compatibility label.
3. In Project Settings -> API, copy the project URL and publishable/anon key.
4. Add those values to `.env.local` using `.env.example`.
5. Add the Supabase service-role key as `SUPABASE_SERVICE_ROLE_KEY` only to the server environment. Never prefix it with `NEXT_PUBLIC_`, commit it, or put it in browser code.

## Game content catalogs
Migration 0026 introduced Roblox creator-content categories. Migration 0030 expands these into experience-specific add-ons, graphics/visual guides, game guides, experience assets, UI/audio, scripts/templates, and separate creator tools. Roblox listings are intended for particular experiences or authorized creator workflows, not exclusively for Studio plugins. The internal `roblox_studio_asset` compatibility enum remains a legacy platform classification; the creator UI labels it Roblox platform content. Migration 0027 and 0030 enforce category/platform pairing. Roblox experiences do not share a universal mod or shader loader: visual guides must describe supported in-game settings and cannot be advertised as universal shader injectors or client modifications. Creators must name supported experiences and explain compatibility. Migration 0028 adds supported game-version and installation/import-instruction fields; creators must provide installation instructions before a new listing can be saved. Migration 0029 adds creator-managed preview ordering and soft-hiding; the server upload route limits each listing to eight visible preview images. Roblox content is for authorized Roblox Studio use only; no client injection or exploit functionality is supported.

## Minecraft Bedrock catalog
Migration 0025 adds dedicated categories for Minecraft add-ons, behavior packs, resource packs, texture packs, shaders/visuals, worlds/maps, skins, sounds/music, UI/HUD, animations/particles, and tools/guides. It also adds the explicit `minecraft_bedrock` compatibility label. The creator upload route accepts `.mcworld` archives and the scanner applies the same ZIP safety inspection as other Bedrock package formats. Category availability does not mean the catalog is already populated; creators must submit content they own or have permission to distribute.

## Creator workflow
- `/creators/apply` accepts authenticated creator applications.
- `/creators/dashboard` shows the signed-in user's application and listing records.
- `/creators/listings/new` creates a private draft.
- The creator dashboard links to listing editing and version/file management.
- `/admin/review` is the creator-application review queue.
- `/admin/listings` is the listing moderation queue.
- `/admin/reports` is the queue for community reports, copyright concerns, and creator appeals.
- Creator approval is performed by the `review_creator_application` database function.
- Migration 0004 prevents duplicate pending applications.
- Migration 0005 prevents creators from changing file scan status.
- Migration 0010 adds `submit_listing_for_review` and `moderate_listing`, plus a database trigger that blocks direct creator status changes. Submission requires an approved creator, a complete listing, at least one version, at least one file, and valid clean malware/archive scan attestations for every file. Only an administrator can publish through the moderation function. Publishing rechecks every file's attestation and records an audit action.
- Migration 0011 adds `submit_listing_report`, `submit_copyright_report`, `review_listing_report`, `review_copyright_report`, and `review_creator_appeal`. Authenticated users can report published listings; account-level limits and one-active-report constraints reduce duplicate abuse. Copyright concerns are community reports, not formal legal takedown notices. Creators can appeal their own rejected or removed listings. Admin decisions are audited; accepting an appeal returns an eligible listing to draft for correction and resubmission, never directly to public status. Migration 0012 limits reviews to published listings, prevents creators reviewing their own listings, and keeps each account to one review per listing. Migration 0013 adds user-owned collections and collection items with ownership checks, plus private download history. The download endpoint now requires a signed-in account and records the download before issuing the temporary signed URL. Migration 0014 creates notifications for users who favorite or collect a published listing when a new version is added; users can read and mark their own notifications. Migration 0017 revokes direct client write access to moderation queues and audit records so submissions and decisions must use the validated RPC functions. Migration 0018 routes creator appeals through `submit_creator_appeal`, which verifies ownership and listing status, enforces the appeal text limit, and caps each creator at three submissions per rolling 24 hours. Migration 0019 serializes each account's report submissions so concurrent requests cannot bypass the listing-report (10/day) or copyright-concern (3/day) limits. Migration 0020 prevents closed moderation cases from being reopened or overwritten by stale/repeated decisions; every permitted transition remains audit-logged. Migration 0021 blocks suspended creators from directly inserting, editing, or deleting their listings and version records, in addition to the existing submission and upload checks. Migration 0022 revokes direct client insert/update/delete privileges on `listing_files`; uploads and admin rejection/removal use trusted server routes, while RLS-filtered reads remain available.

## Quarantined uploads
The server endpoint is `POST /api/creator/uploads`. It expects multipart form fields `file`, `listingId`, and `versionId`. It requires a signed-in approved creator, ownership of a draft/rejected listing, and a version belonging to that listing.

Accepted file extensions: ZIP, MCPACK, MCADDON, MCWORLD, RBXM, RBXMX, RBXL, RBXLX, LUA, LUAU, PNG, JPG/JPEG, WEBP, OGG, MP3, WAV, and GLB. The upload endpoint also rejects Bedrock package extensions on Roblox Studio listings and Roblox source/model extensions on Minecraft Bedrock listings. Roblox binary model/place files receive a format-header check; XML model/place files receive a basic XML-header check; Lua/Luau source files must be valid UTF-8 text without NUL bytes. All uploaded content remains quarantined until ClamAV and the applicable archive inspection checks pass. Maximum file size is 50 MB. The route requires a bounded `Content-Length`, enforces a 51 MB multipart request ceiling while streaming the body, limits each creator to 10 upload attempts per rolling hour through the atomic quota in migration 0006, checks file signatures, creates a random storage path, calculates SHA-256, stores the object in the private `listing-quarantine` bucket, and records it with `scan_status = quarantined`.

**Quarantine is not malware scanning.** ZIP-based content may contain unsafe files, and signature checks do not prove a file is safe. No public download or automatic extraction is enabled. Migration 0007 adds malware/archive result fields and a database guard: only a service-role server process can transition a file to clean, and it must provide scanner name/version, completion time, a clean malware result, and a passed archive inspection for ZIP/MCPACK/MCADDON/MCWORLD files. Existing clean records are returned to quarantine by that migration.

## Remaining launch requirements
- Deploy the private ClamAV worker described in `scanner/README.md` with `docker-compose.scanner.yml`. Migrations 0008–0009 add atomic claims, retry limits, and per-claim fencing tokens so expired workers cannot overwrite a newer scan. Migration 0023 rejects jobs after the retry budget is exhausted without releasing the file. The worker includes optional orphaned-object cleanup, disabled by default; operators must first review a 48-hour-grace dry run before enabling deletion. The worker must be running and tested before uploads can be released.
- Extend abuse controls with IP-level throttling, monitoring, and configurable quotas; the current per-account limit is 10 attempts per rolling hour.
- The admin quarantine queue is available at `/admin/uploads`; it can inspect metadata and reject/remove quarantined objects, but cannot approve or mark files clean.
- `GET /api/download/[fileId]` issues a 60-second signed link only when the file's scan status is `clean`, its listing is `published`, and its version belongs to that listing. Migration 0024 adds a service-role-only, serialized download-history RPC that limits each account to 30 downloads per rolling 10 minutes.
- Verify ClamAV connectivity, current signatures, archive preflight, RLS, storage access, upload rollback, authorization, and end-to-end behavior in a separate Supabase test project before production use.
- Complete privacy, retention, formal copyright takedown, and incident-response procedures.

## Local development
Install dependencies and run `npm run dev`. The public landing page does not require Supabase credentials, but creator and upload features do.

## Public listing image previews
- The creator version-management page includes a preview manager: creators can move approved images up or down and hide images from the public listing. Hiding a preview does not delete the underlying version upload.
- Migration 0029 adds `preview_order` and `preview_hidden` to `listing_files`; apply it before deploying the updated creator upload and preview manager routes.
- The upload route enforces a maximum of eight visible image previews per listing. Reordering is limited to clean, scanner-approved images and is checked again on the server.
- PNG, JPEG, and WebP files can be uploaded through the same creator version-upload flow as other supported assets.
- Preview images remain private while quarantined. The marketplace and listing detail page select only image files with `scan_status = clean` attached to a published listing.
- `GET /api/preview/[fileId]` rechecks the clean scan status, published listing, matching version, and image MIME type before issuing a short-lived signed storage redirect. It never exposes the private storage path or service-role key.
- A listing without an approved image uses the built-in category placeholder. Uploading an image does not bypass creator review or listing publication.

## Vercel deployment setup

The public site is deployed at https://junkbot.vercel.app. GitHub pushes to the production branch trigger Vercel deployments.

In Vercel, open the `junkbot` project, then Settings -> Environment Variables. Add the following values for Production (and Preview/Development only when those environments are being used):

- `NEXT_PUBLIC_SUPABASE_URL`: the Supabase project URL from Project Settings -> API.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: the project's publishable/anon key. This is intended for browser use; database access must still be protected by RLS.
- `SUPABASE_SERVICE_ROLE_KEY`: the service-role secret from Project Settings -> API. Mark it sensitive/encrypted, keep it server-only, and never add a `NEXT_PUBLIC_` prefix.

Do not paste secret values into GitHub, source files, issues, or chat. Add the variables in Vercel's dashboard, then redeploy so the deployment receives them. The homepage can render without Supabase configuration, but authenticated creator, moderation, and upload flows require the backend configuration and applied migrations.

Before enabling public uploads:
1. Apply every migration in `supabase/migrations/` in numeric order to the intended Supabase project, including 0015 through 0030.
2. Create the private `listing-quarantine` storage bucket and verify its access policies using the migrations/setup instructions.
3. Deploy the ClamAV scanner worker using `scanner/README.md` and `docker-compose.scanner.yml`; configure its server-side Supabase credentials as secrets in the worker host.
4. Verify scanner claims, clean attestations, archive inspection, RLS, upload rollback, and signed downloads in a separate test project.
5. Keep uploads disabled until those checks pass. A quarantined upload is not a malware scan result.

After adding or changing environment variables, trigger a fresh Vercel deployment. Never use a service-role key in client components or expose it in browser bundles.
