-- File metadata binds a private object to its listing/version and contains the
-- scanner's digest and release state. Writes must go through trusted server routes.
revoke insert, update, delete on table public.listing_files from anon, authenticated;
-- Keep existing RLS-filtered reads for creator dashboards and published listings.
grant select on table public.listing_files to anon, authenticated;
