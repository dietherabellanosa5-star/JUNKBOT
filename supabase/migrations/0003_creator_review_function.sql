-- Transactional creator application review. Only an authenticated admin may call this.
create or replace function public.review_creator_application(
  application_id uuid,
  decision public.creator_application_status,
  note text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  target_user uuid;
begin
  if not public.is_admin() then
    raise exception 'Administrator access required';
  end if;
  if decision not in ('approved', 'rejected') then
    raise exception 'Invalid review decision';
  end if;
  select user_id into target_user
  from public.creator_applications
  where id = application_id and status = 'pending'
  for update;
  if target_user is null then
    raise exception 'Pending application not found';
  end if;
  update public.creator_applications
  set status = decision,
      reviewer_id = auth.uid(),
      reviewer_note = left(coalesce(note, ''), 1000),
      reviewed_at = timezone('utc', now())
  where id = application_id;
  if decision = 'approved' then
    update public.profiles set role = 'creator' where id = target_user;
  end if;
end;
$$;

revoke all on function public.review_creator_application(uuid, public.creator_application_status, text) from public;
grant execute on function public.review_creator_application(uuid, public.creator_application_status, text) to authenticated;
