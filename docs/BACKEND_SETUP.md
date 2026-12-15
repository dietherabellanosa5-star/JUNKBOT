# Backend Setup

JunkBot uses Supabase for PostgreSQL, authentication, and private object storage.

## Create the project
1. Create a Supabase project.
2. Run the SQL migrations in order, through the latest migration in `supabase/migrations/`. The current repository includes migrations 0015 and 0016 in addition to the original saved-listing notification migration; apply all migrations in numeric order before testing the corresponding moderation and notification features.
3. In Project Settings -> API, copy the project URL and publishable/anon key.
4. Add those values to `.env.local` using `.env.example`.
5. Add the Supabase service-role key as `SUPABASE_SERVICE_ROLE_KEY` only to the server environment. Never prefix it with `NEXT_PUBLIC_`, commit it, or put it in browser code.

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
- Migration 0011 adds `submit_listing_report`, `submit_copyright_report`, `review_listing_report`, `review_copyright_report`, and `review_creator_appeal`. Authenticated users can report published listings; account-level limits and one-active-report constraints reduce duplicate abuse. Copyright concerns are community reports, not formal legal takedown notices. Creators can appeal their own rejected or removed listings. Admin decisions are audited; accepting an appeal returns an eligible listing to draft for correction and resubmission, never directly to public status. Migration 0012 limits reviews to published listings, prevents creators reviewing their own listings, and keeps each account to one review per listing. Migration 0013 adds user-owned collections and collection items with ownership checks, plus private download history. The download endpoint now requires a signed-in account and records the download before issuing the temporary signed URL. Migration 0014 creates notifications for users who favorite or collect a published listing when a new version is added; users can read and mark their own notifications.

## Quarantined uploads
The server endpoint is `POST /api/creator/uploads`. It expects multipart form fields `file`, `listingId`, and `versionId`. It requires a signed-in approved creator, ownership of a draft/rejected listing, and a version belonging to that listing.

Accepted file extensions: ZIP, MCPACK, MCADDON, PNG, JPG/JPEG, WEBP, OGG, MP3, WAV, and GLB. Maximum file size is 50 MB. The route requires a bounded `Content-Length`, enforces a 51 MB multipart request ceiling while streaming the body, limits each creator to 10 upload attempts per rolling hour through the atomic quota in migration 0006, checks file signatures, creates a random storage path, calculates SHA-256, stores the object in the private `listing-quarantine` bucket, and records it with `scan_status = quarantined`.

**Quarantine is not malware scanning.** ZIP-based content may contain unsafe files, and signature checks do not prove a file is safe. No public download or automatic extraction is enabled. Migration 0007 adds malware/archive result fields and a database guard: only a service-role server process can transition a file to clean, and it must provide scanner name/version, completion time, a clean malware result, and a passed archive inspection for ZIP/MCPACK/MCADDON files. Existing clean records are returned to quarantine by that migration.

## Remaining launch requirements
- Deploy the private ClamAV worker described in `scanner/README.md` with `docker-compose.scanner.yml`. Migrations 0008–0009 add atomic claims, retry limits, and per-claim fencing tokens so expired workers cannot overwrite a newer scan. The worker must be running and tested before uploads can be released.
- Extend abuse controls with IP-level throttling, monitoring, and configurable quotas; the current per-account limit is 10 attempts per rolling hour.
- The admin quarantine queue is available at `/admin/uploads`; it can inspect metadata and reject/remove quarantined objects, but cannot approve or mark files clean.
- `GET /api/download/[fileId]` issues a 60-second signed link only when the file's scan status is `clean`, its listing is `published`, and its version belongs to that listing.
- Verify ClamAV connectivity, current signatures, archive preflight, RLS, storage access, upload rollback, authorization, and end-to-end behavior in a separate Supabase test project before production use.
- Complete privacy, retention, formal copyright takedown, and incident-response procedures.

## Local development
Install dependencies and run `npm run dev`. The public landing page does not require Supabase credentials, but creator and upload features do.

## Public listing image previews
- PNG, JPEG, and WebP files can be uploaded through the same creator version-upload flow as other supported assets.
- Preview images remain private while quarantined. The marketplace and listing detail page select only image files with `scan_status = clean` attached to a published listing.
- `GET /api/preview/[fileId]` rechecks the clean scan status, published listing, matching version, and image MIME type before issuing a short-lived signed storage redirect. It never exposes the private storage path or service-role key.
- A listing without an approved image uses the built-in category placeholder. Uploading an image does not bypass creator review or listing publication.