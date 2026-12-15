-- Serialize download-history writes and apply a per-user download rate limit.
-- The service-role-only RPC keeps clients from bypassing the secure download route.
create or replace function public.record_listing_download(
  p_user_id uuid,
  p_listing_id uuid,
  p_version_id uuid,
  p_file_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  recent_downloads integer;
begin
  if auth.role() <> 'service_role' then
    raise exception 'service role required' using errcode = '42501';
  end if;
  if p_user_id is null or p_listing_id is null or p_version_id is null or p_file_id is null then
    raise exception 'download fields are required' using errcode = '22004';
  end if;

  perform pg_advisory_xact_lock(hashtext('listing-download:' || p_user_id::text)::bigint);

  select count(*) into recent_downloads
  from public.download_history
  where user_id = p_user_id
    and downloaded_at > now() - interval '10 minutes';

  if recent_downloads >= 30 then
    return false;
  end if;

  insert into public.download_history(user_id, listing_id, version_id, file_id)
  values (p_user_id, p_listing_id, p_version_id, p_file_id);

  return true;
end;
$$;

revoke all on function public.record_listing_download(uuid, uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.record_listing_download(uuid, uuid, uuid, uuid) to service_role;
