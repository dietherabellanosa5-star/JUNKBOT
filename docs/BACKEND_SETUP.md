# Backend Setup

JunkBot uses Supabase for PostgreSQL, authentication, and private object storage.

## Create the project
1. Create a Supabase project.
2. Open the SQL Editor and run the migrations in order:
   - `supabase/migrations/0001_initial_schema.sql`
   - `supabase/migrations/0002_creator_applications.sql`
   - `supabase/migrations/0003_creator_review_function.sql`
   - `supabase/migrations/0004_creator_application_guard.sql`
3. In Project Settings -> API, copy the project URL and publishable/anon key.
4. Put them in a local `.env.local` using the names in `.env.example`.
5. Never put a Supabase service-role key in browser code or commit secrets.

## Creator workflow
- `/creators/apply` accepts authenticated creator applications.
- `/creators/dashboard` shows the signed-in user's own application status and listing records.
- `/admin/review` is the administrator review queue. The database role and RLS policies—not a hidden URL—must protect admin actions.
- Approval is performed by the `review_creator_application` database function. Do not grant creator roles through client-side profile updates.
- Migration 0004 prevents an account from having multiple pending applications at once.

The creator dashboard and application UI require the Supabase project and migrations to be configured. They are not active against a live database until that setup is complete.

## Storage buckets
Create a private bucket named `listing-quarantine`. Do not make it public. Uploads should be handled by an authenticated server route or edge function that verifies the creator, validates size and file type, stores the object privately, and records its metadata. A separate reviewed-public delivery process can issue short-lived signed URLs only for files whose scan status is clean and whose listing is published.

## Important launch work
The SQL migrations are a starting schema, not a production security certification. Before enabling public uploads, add and test:
- Server-side upload authorization and archive inspection.
- Malware scanning and quarantine release process.
- Rate limits and abuse prevention.
- Strict storage object policies and signed download URLs.
- Review and admin role provisioning outside user-controlled metadata.
- Privacy, retention, copyright takedown, and incident-response procedures.

## Local web development
Install dependencies and run `npm run dev`. Copy `.env.example` to `.env.local` after creating the Supabase project. The initial landing page does not require Supabase credentials yet.
