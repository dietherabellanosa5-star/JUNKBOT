-- Serialize per-account report submissions so concurrent requests cannot
-- bypass the rolling 24-hour limits in the listing or copyright queues.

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

  perform pg_advisory_xact_lock(hashtext('moderation-report:' || auth.uid()::text)::bigint);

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

  perform pg_advisory_xact_lock(hashtext('moderation-report:' || auth.uid()::text)::bigint);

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

revoke all on function public.submit_listing_report(uuid,text,text) from public, anon;
revoke all on function public.submit_copyright_report(uuid,text,text) from public, anon;
grant execute on function public.submit_listing_report(uuid,text,text) to authenticated;
grant execute on function public.submit_copyright_report(uuid,text,text) to authenticated;
