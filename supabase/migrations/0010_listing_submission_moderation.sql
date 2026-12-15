-- Secure listing submission and administrator moderation.
-- Creators cannot set pending_review/published directly through table updates.

create or replace function public.guard_listing_status_transition()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  transition_action text := current_setting('app.junkbot_listing_transition', true);
begin
  if new.status is not distinct from old.status then
    return new;
  end if;

  if coalesce(auth.role(), '') = 'service_role' or public.is_admin() then
    return new;
  end if;

  if transition_action = 'submit'
    and old.status in ('draft', 'rejected')
    and new.status = 'pending_review'
    and old.creator_id = auth.uid()
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'creator'
    )
  then
    return new;
  end if;

  raise exception 'Listing status changes must use the authorized workflow';
end;
$$;

drop trigger if exists listings_status_transition_guard on public.listings;
create trigger listings_status_transition_guard
before update of status on public.listings
for each row execute function public.guard_listing_status_transition();

create or replace function public.submit_listing_for_review(p_listing_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  target public.listings%rowtype;
  version_count integer;
  file_count integer;
  invalid_file_count integer;
begin
  if auth.uid() is null then
    raise exception 'Sign in is required';
  end if;

  select * into target
  from public.listings
  where id = p_listing_id and creator_id = auth.uid()
  for update;

  if not found then
    raise exception 'Listing not found or not owned by this account';
  end if;

  if target.status not in ('draft', 'rejected') then
    raise exception 'Only draft or rejected listings can be submitted';
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'creator'
  ) then
    raise exception 'Approved creator access is required';
  end if;

  if char_length(btrim(target.title)) < 3
    or char_length(btrim(target.description)) < 10
    or target.category_id is null
    or not exists (select 1 from public.categories c where c.id = target.category_id and c.is_active)
  then
    raise exception 'Complete the title, description, and active category before submitting';
  end if;

  select count(*) into version_count
  from public.listing_versions v where v.listing_id = p_listing_id;
  if version_count < 1 then
    raise exception 'Create at least one version before submitting';
  end if;

  select count(*) into file_count
  from public.listing_files f
  join public.listing_versions v on v.id = f.version_id and v.listing_id = f.listing_id
  where f.listing_id = p_listing_id and f.scan_status <> 'rejected';
  if file_count < 1 then
    raise exception 'Upload at least one version file before submitting';
  end if;

  select count(*) into invalid_file_count
  from public.listing_files f
  join public.listing_versions v on v.id = f.version_id and v.listing_id = f.listing_id
  where f.listing_id = p_listing_id
    and f.scan_status <> 'rejected'
    and not (
      f.scan_status = 'clean'
      and f.malware_scan_status = 'clean'
      and nullif(btrim(f.scan_engine), '') is not null
      and nullif(btrim(f.scan_engine_version), '') is not null
      and f.scan_completed_at is not null
      and (
        (lower(f.original_filename) ~ '[.](zip|mcpack|mcaddon)$' and f.archive_inspection_status = 'passed')
        or
        (lower(f.original_filename) !~ '[.](zip|mcpack|mcaddon)$' and f.archive_inspection_status = 'not_required')
      )
    );

  if invalid_file_count > 0 then
    raise exception 'Every uploaded file must pass malware scanning and required archive inspection';
  end if;

  perform set_config('app.junkbot_listing_transition', 'submit', true);
  update public.listings
  set status = 'pending_review', rejection_reason = null
  where id = p_listing_id;
end;
$$;

revoke all on function public.submit_listing_for_review(uuid) from public, anon;
grant execute on function public.submit_listing_for_review(uuid) to authenticated;

create or replace function public.moderate_listing(
  p_listing_id uuid,
  p_decision text,
  p_reason text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  target public.listings%rowtype;
  invalid_file_count integer;
begin
  if not public.is_admin() then
    raise exception 'Administrator access is required';
  end if;
  if p_decision not in ('published', 'rejected') then
    raise exception 'Decision must be published or rejected';
  end if;

  select * into target
  from public.listings
  where id = p_listing_id and status = 'pending_review'
  for update;

  if not found then
    raise exception 'Pending listing not found';
  end if;

  if p_decision = 'published' then
    if not exists (select 1 from public.listing_versions v where v.listing_id = p_listing_id) then
      raise exception 'A listing needs at least one version';
    end if;
    if not exists (select 1 from public.listing_files f where f.listing_id = p_listing_id and f.scan_status <> 'rejected') then
      raise exception 'A listing needs at least one file';
    end if;

    select count(*) into invalid_file_count
    from public.listing_files f
    join public.listing_versions v on v.id = f.version_id and v.listing_id = f.listing_id
    where f.listing_id = p_listing_id
      and f.scan_status <> 'rejected'
      and not (
        f.scan_status = 'clean'
        and f.malware_scan_status = 'clean'
        and nullif(btrim(f.scan_engine), '') is not null
        and nullif(btrim(f.scan_engine_version), '') is not null
        and f.scan_completed_at is not null
        and (
          (lower(f.original_filename) ~ '[.](zip|mcpack|mcaddon)$' and f.archive_inspection_status = 'passed')
          or
          (lower(f.original_filename) !~ '[.](zip|mcpack|mcaddon)$' and f.archive_inspection_status = 'not_required')
        )
      );
    if invalid_file_count > 0 then
      raise exception 'Cannot publish: every file must have a valid clean scan attestation';
    end if;
  end if;

  perform set_config('app.junkbot_listing_transition', 'moderate', true);
  update public.listings
  set status = p_decision::public.listing_status,
      rejection_reason = case when p_decision = 'rejected' then left(coalesce(p_reason, ''), 1000) else null end,
      published_at = case when p_decision = 'published' then timezone('utc', now()) else null end
  where id = p_listing_id;

  insert into public.moderation_actions (admin_id, listing_id, action, notes)
  values (
    auth.uid(), p_listing_id,
    case when p_decision = 'published' then 'published_listing' else 'rejected_listing' end,
    left(coalesce(p_reason, ''), 1000)
  );
end;
$$;

revoke all on function public.moderate_listing(uuid, text, text) from public, anon;
grant execute on function public.moderate_listing(uuid, text, text) to authenticated;
