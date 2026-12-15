-- Prevent stale or repeated moderator actions from overwriting a final decision.
-- Every transition must start from an active case and is recorded in the audit log.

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
  if p_status is null or p_status not in ('reviewing','resolved','dismissed') then
    raise exception 'Invalid report status';
  end if;

  select * into target from public.reports where id=p_report_id for update;
  if not found then raise exception 'Report not found'; end if;
  if target.status not in ('open','reviewing') then
    raise exception 'This report has already been closed';
  end if;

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
  if p_status is null or p_status not in ('reviewing','resolved','dismissed') then
    raise exception 'Invalid copyright report status';
  end if;

  select * into target from public.copyright_reports where id=p_report_id for update;
  if not found then raise exception 'Copyright report not found'; end if;
  if target.status not in ('open','reviewing') then
    raise exception 'This copyright concern has already been closed';
  end if;

  update public.copyright_reports
  set status=p_status,admin_note=left(coalesce(p_notes,''),2000)
  where id=p_report_id;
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
  if p_status is null or p_status not in ('reviewing','accepted','denied') then
    raise exception 'Invalid appeal status';
  end if;

  select * into target from public.creator_appeals where id=p_appeal_id for update;
  if not found then raise exception 'Appeal not found'; end if;
  if target.status not in ('open','reviewing') then
    raise exception 'This appeal has already been closed';
  end if;

  update public.creator_appeals
  set status=p_status,admin_note=left(coalesce(p_notes,''),2000)
  where id=p_appeal_id;
  insert into public.moderation_actions(admin_id,listing_id,action,notes)
  values(auth.uid(),target.listing_id,'creator_appeal_'||p_status,left(coalesce(p_notes,''),2000));

  if p_status='accepted' then
    update public.listings
    set status='draft',rejection_reason=null
    where id=target.listing_id
      and creator_id=target.creator_id
      and status in ('rejected','removed');
  end if;
end;
$$;

revoke all on function public.review_listing_report(uuid,text,text) from public, anon;
revoke all on function public.review_copyright_report(uuid,text,text) from public, anon;
revoke all on function public.review_creator_appeal(uuid,text,text) from public, anon;
grant execute on function public.review_listing_report(uuid,text,text) to authenticated;
grant execute on function public.review_copyright_report(uuid,text,text) to authenticated;
grant execute on function public.review_creator_appeal(uuid,text,text) to authenticated;
