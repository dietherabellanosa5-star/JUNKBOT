-- Atomic per-creator upload quota. The API uses the service role only after verifying
-- the caller's Supabase session and creator/admin role.
create table if not exists public.creator_upload_quotas (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null default timezone('utc', now()),
  upload_count integer not null default 0 check (upload_count >= 0)
);

alter table public.creator_upload_quotas enable row level security;

create or replace function public.consume_creator_upload_quota(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  current_count integer;
begin
  if p_user_id is null then
    raise exception 'User ID is required';
  end if;

  insert into public.creator_upload_quotas (user_id, window_started_at, upload_count)
  values (p_user_id, timezone('utc', now()), 1)
  on conflict (user_id) do update
  set
    upload_count = case
      when public.creator_upload_quotas.window_started_at <= timezone('utc', now()) - interval '1 hour' then 1
      else public.creator_upload_quotas.upload_count + 1
    end,
    window_started_at = case
      when public.creator_upload_quotas.window_started_at <= timezone('utc', now()) - interval '1 hour' then timezone('utc', now())
      else public.creator_upload_quotas.window_started_at
    end
  returning upload_count into current_count;

  return current_count <= 10;
end;
$$;

revoke all on function public.consume_creator_upload_quota(uuid) from public, anon, authenticated;
grant execute on function public.consume_creator_upload_quota(uuid) to service_role;
