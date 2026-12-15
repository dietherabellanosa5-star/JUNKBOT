# Backend Setup

JunkBot uses Supabase for PostgreSQL, authentication, and private object storage.

## Create the project
1. Create a Supabase project.
2. Open the SQL Editor and run `supabase/migrations/0001_initial_schema.sql`, then `supabase/migrations/0002_creator_applications.sql`, and finally `supabase/migrations/0003_creator_review_function.sql`.
3. In Project Settings -> API, copy the project URL and publishable/anon key.
4. Put them in a local `.env.local` using the names in `.env.example`.
5. Never put a Supabase service-role key in browser code or commit secrets.

## Storage buckets
Create a private bucket named `listing-quarantine`. Do not make it public. Uploads should be handled by an authenticated server route or edge function that verifies the creator, validates size and file type, stores the object privately, and records its metadata. A separate reviewed-public delivery process can issue short-lived signed URLs only for files whose scan status is clean and whose listing is published.

## Important launch work
The initial SQL migration is a starting schema, not a production security certification. Before enabling public uploads, add and test:
- Server-side upload authorization and archive inspection.
- Malware scanning and quarantine release process.
- Rate limits and abuse prevention.
- Strict storage object policies and signed download URLs.
- Review and admin role provisioning outside user-controlled metadata.
- Privacy, retention, copyright takedown, and incident-response procedures.

## Local web development
Install dependencies and run `npm run dev`. Copy `.env.example` to `.env.local` after creating the Supabase project. The initial landing page does not require Supabase credentials yet.
