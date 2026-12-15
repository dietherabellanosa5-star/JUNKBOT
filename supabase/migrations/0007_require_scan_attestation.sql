-- Require trusted scan metadata before any file can leave quarantine.
alter table public.listing_files
  add column if not exists malware_scan_status text not null default 'pending'
    check (malware_scan_status in ('pending', 'clean', 'infected', 'error')),
  add column if not exists archive_inspection_status text not null default 'pending'
    check (archive_inspection_status in ('pending', 'passed', 'rejected', 'not_required', 'error')),
  add column if not exists scan_engine text,
  add column if not exists scan_engine_version text,
  add column if not exists scan_completed_at timestamptz;

-- Existing manually-cleared records are returned to quarantine until they can
-- be re-scanned with the new attestation requirements.
update public.listing_files set scan_status = 'quarantined' where scan_status = 'clean';

alter table public.listing_files
  add constraint listing_files_clean_requires_attestation check (
    scan_status <> 'clean'
    or (
      malware_scan_status = 'clean'
      and scan_engine is not null and btrim(scan_engine) <> ''
      and scan_engine_version is not null and btrim(scan_engine_version) <> ''
      and scan_completed_at is not null
      and (
        (lower(original_filename) ~ '\\.(zip|mcpack|mcaddon) public.guard_file_release()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  archive_required boolean;
begin
  if new.scan_status = 'clean' and old.scan_status is distinct from 'clean' then
    if coalesce(auth.role(), '') <> 'service_role' then
      raise exception 'Only the trusted server scanner may release quarantined files';
    end if;

    archive_required := lower(new.original_filename) ~ '\.(zip|mcpack|mcaddon)$';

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

drop trigger if exists listing_files_release_guard on public.listing_files;
create trigger listing_files_release_guard
before update of scan_status, malware_scan_status, archive_inspection_status,
  scan_engine, scan_engine_version, scan_completed_at
on public.listing_files
for each row execute function public.guard_file_release();

comment on column public.listing_files.malware_scan_status is
  'Trusted scanner result. Files remain quarantined unless this is clean and required checks pass.';
comment on column public.listing_files.archive_inspection_status is
  'Archive preflight result; ZIP/MCPACK/MCADDON files require passed.';
 and archive_inspection_status = 'passed')
        or
        (lower(original_filename) !~ '\\.(zip|mcpack|mcaddon) public.guard_file_release()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  archive_required boolean;
begin
  if new.scan_status = 'clean' and old.scan_status is distinct from 'clean' then
    if coalesce(auth.role(), '') <> 'service_role' then
      raise exception 'Only the trusted server scanner may release quarantined files';
    end if;

    archive_required := lower(new.original_filename) ~ '\.(zip|mcpack|mcaddon)$';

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

drop trigger if exists listing_files_release_guard on public.listing_files;
create trigger listing_files_release_guard
before update of scan_status, malware_scan_status, archive_inspection_status,
  scan_engine, scan_engine_version, scan_completed_at
on public.listing_files
for each row execute function public.guard_file_release();

comment on column public.listing_files.malware_scan_status is
  'Trusted scanner result. Files remain quarantined unless this is clean and required checks pass.';
comment on column public.listing_files.archive_inspection_status is
  'Archive preflight result; ZIP/MCPACK/MCADDON files require passed.';
 and archive_inspection_status = 'not_required')
      )
    )
  );

create or replace function public.guard_file_release()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  archive_required boolean;
begin
  if new.scan_status = 'clean' and old.scan_status is distinct from 'clean' then
    if coalesce(auth.role(), '') <> 'service_role' then
      raise exception 'Only the trusted server scanner may release quarantined files';
    end if;

    archive_required := lower(new.original_filename) ~ '\.(zip|mcpack|mcaddon)$';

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

drop trigger if exists listing_files_release_guard on public.listing_files;
create trigger listing_files_release_guard
before update of scan_status, malware_scan_status, archive_inspection_status,
  scan_engine, scan_engine_version, scan_completed_at
on public.listing_files
for each row execute function public.guard_file_release();

comment on column public.listing_files.malware_scan_status is
  'Trusted scanner result. Files remain quarantined unless this is clean and required checks pass.';
comment on column public.listing_files.archive_inspection_status is
  'Archive preflight result; ZIP/MCPACK/MCADDON files require passed.';
