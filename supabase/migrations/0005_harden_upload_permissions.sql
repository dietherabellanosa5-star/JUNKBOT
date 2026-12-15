-- Harden creator listing edits and uploaded-file metadata permissions.
drop policy if exists "Creators update their own unpublished listings" on public.listings;
create policy "Approved creators update their own unpublished listings"
on public.listings for update
using (
  creator_id = auth.uid()
  and status in ('draft', 'rejected')
  and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'creator')
)
with check (
  creator_id = auth.uid()
  and status in ('draft', 'pending_review', 'rejected')
  and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'creator')
);

-- Remove the old FOR ALL policy, which let creators alter their scan_status.
drop policy if exists "Listing owners and admins manage file metadata" on public.listing_files;

create policy "Creators add quarantined metadata to their own drafts"
on public.listing_files for insert
with check (
  scan_status = 'quarantined'
  and exists (
    select 1 from public.listings l
    join public.listing_versions v on v.listing_id = l.id
    where l.id = listing_files.listing_id
      and v.id = listing_files.version_id
      and l.creator_id = auth.uid()
      and l.status in ('draft', 'rejected')
  )
);

create policy "Admins update file scan metadata"
on public.listing_files for update
using (public.is_admin())
with check (public.is_admin());

create policy "Creators delete quarantined files from their own listings"
on public.listing_files for delete
using (
  scan_status = 'quarantined'
  and exists (select 1 from public.listings l where l.id = listing_files.listing_id and l.creator_id = auth.uid())
);

create policy "Admins delete file metadata"
on public.listing_files for delete
using (public.is_admin());

-- All end-user uploads go through the server route and service role after
-- session, creator role, listing ownership, file signature, and size checks.
-- No direct authenticated storage write policy is created.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'listing-quarantine', 'listing-quarantine', false, 52428800,
  array['application/zip','image/png','image/jpeg','image/webp','audio/ogg','audio/mpeg','audio/wav','model/gltf-binary']
)
on conflict (id) do update
set public = false, file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;
