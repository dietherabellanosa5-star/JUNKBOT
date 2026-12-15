-- User reports, copyright concerns, creator appeals, and audited admin decisions.

create table public.creator_appeals (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  creator_id uuid not null references public.profiles(id) on delete restrict,
  reason text not null,
  status text not null default 'open' check (status in ('open','reviewing','accepted','denied')),
  admin_note text not null default '',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint creator_appeal_reason_length check (char_length(btrim(reason)) between 20 and 3000),
  constraint creator_appeal_admin_note_length check (char_length(admin_note) <= 2000)
);

create unique index creator_appeals_one_open_per_listing
on public.creator_appeals(listing_id)
where status in ('open','reviewing');

create trigger creator_appeals_updated_at before update on public.creator_appeals
for each row execute function public.set_updated_at();

create table public.copyright_reports (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete restrict,
  work_description text not null,
  details text not null,
  status text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
  admin_note text not null default '',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint copyright_work_length check (char_length(btrim(work_description)) between 5 and 300),
  constraint copyright_details_length check (char_length(btrim(details)) between 20 and 3000),
  constraint copyright_admin_note_length check (char_length(admin_note) <= 2000)
);

create trigger copyright_reports_updated_at before update on public.copyright_reports
for each row execute function public.set_updated_at();

alter table public.creator_appeals enable row level security;
alter table public.copyright_reports enable row level security;

create policy "Creators submit appeals for their own rejected or removed listings"
on public.creator_appeals for insert to authenticated
with check (
  creator_id = auth.uid()
  and exists (
    select 1 from public.listings l
    join public.profiles p on p.id = l.creator_id
    where l.id = listing_id and l.creator_id = auth.uid()
      and l.status in ('rejected','removed')
      and p.role = 'creator'
  )
  and status = 'open'
  and admin_note = ''
  and char_length(btrim(reason)) between 20 and 3000
  and (false or true) -- policy remains limited to the creator-owned listing above

  );
create policy "Creators and admins read appeals"
on public.creator_appeals for select to authenticated
using (creator_id = auth.uid() or public.is_admin());
create policy "Admins update appeals"
on public.creator_appeals for update to authenticated
using (public.is_admin()) with check (public.is_admin());

create policy "Users submit copyright concerns for published listings"
on public.copyright_reports for insert to authenticated
with check (
  reporter_id = auth.uid()
  and exists (select 1 from public.listings l where l.id = listing_id and l.status = 'published')
);
create policy "Reporters and admins read copyright concerns"
on public.copyright_reports for select to authenticated
using (reporter_id = auth.uid() or public.is_admin());
create policy "Admins update copyright concerns"
on public.copyright_reports for update to authenticated
using (public.is_admin()) with check (public.is_admin());

create or replace function public.submit_listing_report(
  p_listing_id uuid,
  p_reason text,
  p_details text default ''
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  report_id uuid;
  clean_reason text := lower(btrim(coalesce(p_reason, '')));
begin
  if auth.uid() is null then raise exception 'Sign in is required'; end if;
  if clean_reason not in ('spam','malware_or_unsafe_file','copyright','misleading','inappropriate','other') then
    raise exception 'Choose a valid report reason';
  end if;
  if char_length(coalesce(p_details,'')) > 3000 then raise exception 'Report details are too long'; end if;
  if (select count(*) from public.reports where reporter_id=auth.uid() and created_at > now()-interval '24 hours') >= 10 then
    raise exception 'Daily report limit reached';
  end if;
  if not exists (select 1 from public.listings where id=p_listing_id and status='published') then
    raise exception 'Published listing not found';
  end if;
  if exists (select 1 from public.listings where id=p_listing_id and creator_id=auth.uid()) then
    raise exception 'You cannot report your own listing';
  end if;
  if exists (select 1 from public.reports where listing_id=p_listing_id and reporter_id=auth.uid() and status in ('open','reviewing')) then
    raise exception 'You already have an open report for this listing';
  end if;
  insert into public.reports(reporter_id,listing_id,reason,details)
  values(auth.uid(),p_listing_id,clean_reason,left(coalesce(p_details,''),3000))
  returning id into report_id;
  return report_id;
end;
$$;

revoke all on function public.submit_listing_report(uuid,text,text) from public, anon;
grant execute on function public.submit_listing_report(uuid,text,text) to authenticated;

create or replace function public.review_listing_report(
  p_report_id uuid,
  p_status text,
  p_notes text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare target public.reports%rowtype;
begin
  if not public.is_admin() then raise exception 'Administrator access is required'; end if;
  if p_status not in ('reviewing','resolved','dismissed') then raise exception 'Invalid report status'; end if;
  select * into target from public.reports where id=p_report_id for update;
  if not found then raise exception 'Report not found'; end if;
  update public.reports set status=p_status where id=p_report_id;
  insert into public.moderation_actions(admin_id,listing_id,report_id,action,notes)
  values(auth.uid(),target.listing_id,p_report_id,'report_'||p_status,left(coalesce(p_notes,''),2000));
end;
$$;

create or replace function public.review_copyright_report(
  p_report_id uuid,
  p_status text,
  p_notes text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare target public.copyright_reports%rowtype;
begin
  if not public.is_admin() then raise exception 'Administrator access is required'; end if;
  if p_status not in ('reviewing','resolved','dismissed') then raise exception 'Invalid copyright report status'; end if;
  select * into target from public.copyright_reports where id=p_report_id for update;
  if not found then raise exception 'Copyright report not found'; end if;
  update public.copyright_reports set status=p_status,admin_note=left(coalesce(p_notes,''),2000) where id=p_report_id;
  insert into public.moderation_actions(admin_id,listing_id,action,notes)
  values(auth.uid(),target.listing_id,'copyright_report_'||p_status,left(coalesce(p_notes,''),2000));
end;
$$;

create or replace function public.review_creator_appeal(
  p_appeal_id uuid,
  p_status text,
  p_notes text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare target public.creator_appeals%rowtype;
begin
  if not public.is_admin() then raise exception 'Administrator access is required'; end if;
  if p_status not in ('reviewing','accepted','denied') then raise exception 'Invalid appeal status'; end if;
  select * into target from public.creator_appeals where id=p_appeal_id for update;
  if not found then raise exception 'Appeal not found'; end if;
  update public.creator_appeals set status=p_status,admin_note=left(coalesce(p_notes,''),2000) where id=p_appeal_id;
  insert into public.moderation_actions(admin_id,listing_id,action,notes)
  values(auth.uid(),target.listing_id,'creator_appeal_'||p_status,left(coalesce(p_notes,''),2000));
  if p_status='accepted' then
    update public.listings set status='draft',rejection_reason=null where id=target.listing_id and creator_id=target.creator_id and status in ('rejected','removed');
  end if;
end;
$$;

revoke all on function public.review_listing_report(uuid,text,text) from public, anon;
revoke all on function public.review_copyright_report(uuid,text,text) from public, anon;
revoke all on function public.review_creator_appeal(uuid,text,text) from public, anon;
grant execute on function public.review_listing_report(uuid,text,text) to authenticated;
grant execute on function public.review_copyright_report(uuid,text,text) to authenticated;
grant execute on function public.review_creator_appeal(uuid,text,text) to authenticated;

-- Route reports through validated, account-rate-limited RPCs instead of direct table inserts.
drop policy if exists "Users create reports" on public.reports;
drop policy if exists "Users submit copyright concerns for published listings" on public.copyright_reports;

create unique index reports_one_active_per_reporter_listing
on public.reports(reporter_id,listing_id)
where status in ('open','reviewing');

create unique index copyright_reports_one_active_per_reporter_listing
on public.copyright_reports(reporter_id,listing_id)
where status in ('open','reviewing');

create or replace function public.submit_copyright_report(
  p_listing_id uuid,
  p_work_description text,
  p_details text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare new_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in is required'; end if;
  if char_length(btrim(coalesce(p_work_description,''))) not between 5 and 300 then
    raise exception 'Describe the work using 5 to 300 characters';
  end if;
  if char_length(btrim(coalesce(p_details,''))) not between 20 and 3000 then
    raise exception 'Provide 20 to 3000 characters of details';
  end if;
  if not exists(select 1 from public.listings where id=p_listing_id and status='published') then
    raise exception 'Published listing not found';
  end if;
  if exists(select 1 from public.copyright_reports where reporter_id=auth.uid() and listing_id=p_listing_id and status in ('open','reviewing')) then
    raise exception 'You already have an open copyright concern for this listing';
  end if;
  if (select count(*) from public.copyright_reports where reporter_id=auth.uid() and created_at > now()-interval '24 hours') >= 3 then
    raise exception 'Daily copyright concern limit reached';
  end if;
  insert into public.copyright_reports(listing_id,reporter_id,work_description,details)
  values(p_listing_id,auth.uid(),btrim(p_work_description),btrim(p_details))
  returning id into new_id;
  return new_id;
end;
$$;

revoke all on function public.submit_copyright_report(uuid,text,text) from public, anon;
grant execute on function public.submit_copyright_report(uuid,text,text) to authenticated;


-- All moderation writes must go through audited SECURITY DEFINER review functions.
drop policy if exists "Admins update appeals" on public.creator_appeals;
drop policy if exists "Admins update copyright concerns" on public.copyright_reports;
drop policy if exists "Admins manage reports" on public.reports;
