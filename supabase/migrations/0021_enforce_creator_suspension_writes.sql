-- Enforce creator suspensions across every direct listing/version write path.
-- Submission and upload routes already have checks; this closes direct table-write
-- paths that could otherwise let a suspended creator keep modifying their catalog.

create or replace function public.guard_suspended_creator_content_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_creator_id uuid;
  target_listing_id uuid;
begin
  if coalesce(auth.role(), '') = 'service_role' or public.is_admin() then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  if tg_table_name = 'listings' then
    if tg_op = 'DELETE' then
      target_creator_id := old.creator_id;
    else
      target_creator_id := new.creator_id;
    end if;
  else
    if tg_op = 'DELETE' then
      target_listing_id := old.listing_id;
    else
      target_listing_id := new.listing_id;
    end if;

    select creator_id into target_creator_id
    from public.listings
    where id = target_listing_id;
  end if;

  if target_creator_id = auth.uid()
    and public.creator_is_suspended(target_creator_id) then
    raise exception 'Creator account is suspended from managing listings and versions';
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists listings_suspension_write_guard on public.listings;
create trigger listings_suspension_write_guard
before insert or update or delete on public.listings
for each row execute function public.guard_suspended_creator_content_write();

drop trigger if exists listing_versions_suspension_write_guard on public.listing_versions;
create trigger listing_versions_suspension_write_guard
before insert or update or delete on public.listing_versions
for each row execute function public.guard_suspended_creator_content_write();

revoke all on function public.guard_suspended_creator_content_write() from public, anon, authenticated;
