-- Notify users who saved a published listing when a new version is added.
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  listing_id uuid not null references public.listings(id) on delete cascade,
  version_id uuid not null references public.listing_versions(id) on delete cascade,
  title text not null,
  message text not null default '',
  created_at timestamptz not null default timezone('utc', now()),
  read_at timestamptz,
  unique (user_id, version_id),
  constraint notification_title_length check (char_length(title) between 1 and 120),
  constraint notification_message_length check (char_length(message) <= 240)
);

create index notifications_user_unread_idx
on public.notifications(user_id, created_at desc)
where read_at is null;

alter table public.notifications enable row level security;

create policy "Users read their own notifications"
on public.notifications for select to authenticated
using (user_id = auth.uid());

create policy "Users mark their own notifications read"
on public.notifications for update to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

create or replace function public.notify_saved_listing_version()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  listing_title text;
  listing_is_public boolean;
begin
  select title, status = 'published'
    into listing_title, listing_is_public
  from public.listings
  where id = new.listing_id;

  if not coalesce(listing_is_public, false) then
    return new;
  end if;

  insert into public.notifications(user_id, listing_id, version_id, title, message)
  select distinct saved.user_id, new.listing_id, new.id,
    'New version: ' || listing_title,
    'Version ' || new.version || ' is now available.'
  from (
    select f.user_id from public.favorites f
    where f.listing_id = new.listing_id
    union
    select c.user_id
    from public.collection_items ci
    join public.collections c on c.id = ci.collection_id
    where ci.listing_id = new.listing_id
  ) saved
  where saved.user_id is not null
  on conflict (user_id, version_id) do nothing;

  return new;
end;
$$;

create trigger listing_version_saved_notifications
after insert on public.listing_versions
for each row execute function public.notify_saved_listing_version();
