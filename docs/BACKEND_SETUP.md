# Backend Setup

JunkBot uses Supabase for PostgreSQL, authentication, and private object storage.

## Create the project
1. Create a Supabase project.
2. Run the SQL migrations in order: `0001_initial_schema.sql` through `0009_scanner_claim_fencing.sql`.
3. In Project Settings -> API, copy the project URL and publishable/anon key.
4. Add those values to `.env.local` using `.env.example`.
5. Add the Supabase service-role key as `SUPABASE_SERVICE_ROLE_KEY` only to the server environment. Never prefix it with `NEXT_PUBLIC_`, commit it, or put it in browser code.

## Creator workflow
- `/creators/apply` accepts authenticated creator applications.
- `/creators/dashboard` shows the signed-in user's application status and listing records.
- `/admin/review` is the administrator review queue. Database roles and RLS—not a hidden URL—protect admin actions.
- Creator approval is performed by the `review_creator_application` database function.
- Migration 0004 prevents duplicate pending applications.
- Migration 0005 prevents creators from changing file scan status or editing listings after losing creator privileges.

## Quarantined uploads
The server endpoint is `POST /api/creator/uploads`. It expects multipart form fields `file`, `listingId`, and `versionId`. It requires a signed-in approved creator, ownership of a draft/rejected listing, and a version belonging to that listing.

Accepted file extensions: ZIP, MCPACK, MCADDON, PNG, JPG/JPEG, WEBP, OGG, MP3, WAV, and GLB. Maximum file size is 50 MB. The route requires a bounded `Content-Length`, enforces a 51 MB multipart request ceiling while streaming the body, limits each creator to 10 upload attempts per rolling hour through the atomic quota in migration 0006, checks file signatures, creates a random storage path, calculates SHA-256, stores the object in the private `listing-quarantine` bucket, and records it with `scan_status = quarantined`. The quota function is executable only by the service role; the API calls it only after checking the caller's session and creator/admin role.

**Quarantine is not malware scanning.** ZIP-based content may contain unsafe files, and signature checks do not prove a file is safe. No public download or automatic extraction is enabled. Do not change a file's scan status to clean until a real malware scanner and archive inspection process has been integrated and tested. Migration 0007 adds malware/archive result fields and a database guard: only a service-role server process can transition a file to clean, and it must provide scanner name/version, completion time, a clean malware result, and a passed archive inspection for ZIP/MCPACK/MCADDON files. Existing clean records are returned to quarantine by that migration. The service-role key is required only on the server.

## Remaining launch requirements
- Deploy the private ClamAV worker described in `scanner/README.md` with `docker-compose.scanner.yml`. Migrations 0008–0009 add atomic claims, retry limits, and per-claim fencing tokens so expired workers cannot overwrite a newer scan. The worker must be running and tested before uploads can be released.
- Extend abuse controls with IP-level throttling, monitoring, and configurable quotas; the current per-account limit is 10 attempts per rolling hour.
- The admin quarantine queue is available at `/admin/uploads`; its API only permits admins to inspect metadata and reject/remove quarantined objects. It deliberately has no approve/mark-clean action.
- `GET /api/download/[fileId]` issues a 60-second signed link only when the file's scan status is `clean`, its listing is `published`, and its version belongs to that listing. The object remains in the private quarantine bucket; direct public storage access is not enabled.
- Verify the ClamAV container's configured scan-size limits, updated signatures, worker connectivity, archive preflight tests, and end-to-end behavior in a separate Supabase test project before production use. The scanner stack is not deployed automatically by the website CI.
- Test RLS, storage access, upload rollback, and authorization with real Supabase accounts.
- Complete privacy, retention, copyright takedown, and incident-response procedures.

## Local development
Install dependencies and run `npm run dev`. The public landing page does not require Supabase credentials, but creator and upload features do.
