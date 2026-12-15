-- Fence scanner writes with a unique token for each lease. A worker whose
-- lease expires cannot overwrite a newer worker's result.
alter table public.listing_files
  add column if not exists scanner_claim_token uuid;

drop function if exists public.claim_quarantined_files(integer);

create function public.claim_quarantined_files(p_limit integer default 5)
returns table (
  id uuid,
  storage_path text,
  original_filename text,
  size_bytes bigint,
  sha256 text,
  scanner_claim_token uuid
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Only the scanner service may claim uploads';
  end if;

  return query
  with candidates as (
    select f.id
    from public.listing_files f
    where f.scan_status = 'quarantined'
      and f.malware_scan_status in ('pending', 'error')
      and f.scanner_attempts < 5
      and (f.scanner_claimed_at is null
        or f.scanner_claimed_at < now() - interval '15 minutes')
    order by f.created_at asc
    for update skip locked
    limit least(greatest(coalesce(p_limit, 5), 1), 10)
  ),
  claimed as (
    update public.listing_files f
    set scanner_claimed_at = now(),
        scanner_claim_token = gen_random_uuid(),
        scanner_attempts = f.scanner_attempts + 1,
        scanner_last_error = null
    from candidates c
    where f.id = c.id
    returning f.id, f.storage_path, f.original_filename, f.size_bytes,
              f.sha256, f.scanner_claim_token
  )
  select claimed.id, claimed.storage_path, claimed.original_filename,
         claimed.size_bytes, claimed.sha256, claimed.scanner_claim_token
  from claimed;
end;
$$;

revoke all on function public.claim_quarantined_files(integer) from public, anon, authenticated;
grant execute on function public.claim_quarantined_files(integer) to service_role;

-- Moderators may reject an upload, but cannot alter the claim token or any
-- scanner-owned metadata.
create or replace function public.guard_file_release()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  archive_required boolean;
begin
  if coalesce(auth.role(), '') <> 'service_role'
    and (
      new.scan_status is distinct from old.scan_status
      or new.malware_scan_status is distinct from old.malware_scan_status
      or new.archive_inspection_status is distinct from old.archive_inspection_status
      or new.scan_engine is distinct from old.scan_engine
      or new.scan_engine_version is distinct from old.scan_engine_version
      or new.scan_completed_at is distinct from old.scan_completed_at
      or new.scanner_claimed_at is distinct from old.scanner_claimed_at
      or new.scanner_claim_token is distinct from old.scanner_claim_token
      or new.scanner_attempts is distinct from old.scanner_attempts
      or new.scanner_last_error is distinct from old.scanner_last_error
    )
  then
    if not (
      old.scan_status = 'quarantined'
      and new.scan_status = 'rejected'
      and new.malware_scan_status is not distinct from old.malware_scan_status
      and new.archive_inspection_status is not distinct from old.archive_inspection_status
      and new.scan_engine is not distinct from old.scan_engine
      and new.scan_engine_version is not distinct from old.scan_engine_version
      and new.scan_completed_at is not distinct from old.scan_completed_at
      and new.scanner_claimed_at is not distinct from old.scanner_claimed_at
      and new.scanner_claim_token is not distinct from old.scanner_claim_token
      and new.scanner_attempts is not distinct from old.scanner_attempts
      and new.scanner_last_error is not distinct from old.scanner_last_error
    ) then
      raise exception 'Only the trusted scanner service may change scan metadata';
    end if;
  end if;

  if new.scan_status = 'clean' and old.scan_status is distinct from 'clean' then
    archive_required := lower(new.original_filename) ~ '[.](zip|mcpack|mcaddon)$';

    if new.malware_scan_status <> 'clean'
      or new.scan_engine is null or btrim(new.scan_engine) = ''
      or new.scan_engine_version is null or btrim(new.scan_engine_version) = ''
      or new.scan_completed_at is null
      or (archive_required and new.archive_inspection_status <> 'passed')
      or (not archive_required and new.archive_inspection_status <> 'not_required') then
      raise exception 'A completed malware scan and required archive inspection are mandatory';
    end if;
  end if;

  return new;
end;
$$;


-- Run the guard for every row update, not only updates naming scan columns.
-- This protects scanner lease fields as well as scan attestations while still
-- allowing unrelated permitted updates and moderator rejection.
drop trigger if exists listing_files_release_guard on public.listing_files;
create trigger listing_files_release_guard
before update on public.listing_files
for each row execute function public.guard_file_release();
