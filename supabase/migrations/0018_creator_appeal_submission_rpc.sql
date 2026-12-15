-- Route creator appeals through an account-rate-limited SECURITY DEFINER function.
-- This prevents direct client inserts from bypassing submission validation.

create or replace function public.submit_creator_appeal(
  p_listing_id uuid,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_id uuid;
  clean_reason text := btrim(coalesce(p_reason, ''));
begin
  if auth.uid() is null then
    raise exception 'Sign in is required';
  end if;

  if char_length(clean_reason) not between 20 and 3000 then
    raise exception 'Appeal reason must be between 20 and 3000 characters';
  end if;

  if not exists (
    select 1
    from public.listings l
    join public.profiles p on p.id = l.creator_id
    where l.id = p_listing_id
      and l.creator_id = auth.uid()
      and l.status in ('rejected', 'removed')
      and p.role = 'creator'
  ) then
    raise exception 'Only your own rejected or removed listing can be appealed';
  end if;

  -- Serialize submissions per account so concurrent requests cannot bypass the daily cap.
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));

  if (
    select count(*)
    from public.creator_appeals
    where creator_id = auth.uid()
      and created_at > now() - interval '24 hours'
  ) >= 3 then
    raise exception 'Daily appeal limit reached. Try again later.';
  end if;

  if exists (
    select 1 from public.creator_appeals
    where listing_id = p_listing_id and status in ('open', 'reviewing')
  ) then
    raise exception 'This listing already has an active appeal';
  end if;

  insert into public.creator_appeals(listing_id, creator_id, reason, status, admin_note)
  values (p_listing_id, auth.uid(), clean_reason, 'open', '')
  returning id into new_id;

  return new_id;
end;
$$;

drop policy if exists "Creators submit appeals for their own rejected or removed listings"
  on public.creator_appeals;

revoke insert, update, delete on table public.creator_appeals from anon, authenticated;
revoke all on function public.submit_creator_appeal(uuid, text) from public, anon;
grant execute on function public.submit_creator_appeal(uuid, text) to authenticated;
