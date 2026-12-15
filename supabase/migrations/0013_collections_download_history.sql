-- User-created collections and private download history.
create table public.collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  description text not null default '',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint collection_name_length check (char_length(btrim(name)) between 1 and 40),
  constraint collection_description_length check (char_length(description) <= 240),
  constraint collections_user_name_unique unique (user_id, name)
);

create table public.collection_items (
  collection_id uuid not null references public.collections(id) on delete cascade,
  listing_id uuid not null references public.listings(id) on delete cascade,
  added_at timestamptz not null default timezone('utc', now()),
  primary key (collection_id, listing_id)
);

create index collection_items_listing_idx on public.collection_items(listing_id);
create trigger collections_updated_at before update on public.collections
for each row execute function public.set_updated_at();

alter table public.collections enable row level security;
alter table public.collection_items enable row level security;

create policy "Users read their own collections"
on public.collections for select to authenticated
using (user_id = auth.uid());

create policy "Users create their own collections"
on public.collections for insert to authenticated
with check (user_id = auth.uid());

create policy "Users update their own collections"
on public.collections for update to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

create policy "Users delete their own collections"
on public.collections for delete to authenticated
using (user_id = auth.uid());

create policy "Users read items in their collections"
on public.collection_items for select to authenticated
using (exists (
  select 1 from public.collections c
  where c.id = collection_id and c.user_id = auth.uid()
));

create policy "Users add published listings to their collections"
on public.collection_items for insert to authenticated
with check (
  exists (select 1 from public.collections c
    where c.id = collection_id and c.user_id = auth.uid())
  and exists (select 1 from public.listings l
    where l.id = listing_id and l.status = 'published')
);

create policy "Users remove items from their collections"
on public.collection_items for delete to authenticated
using (exists (
  select 1 from public.collections c
  where c.id = collection_id and c.user_id = auth.uid()
));

create table public.download_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  listing_id uuid not null references public.listings(id) on delete cascade,
  version_id uuid not null references public.listing_versions(id) on delete cascade,
  file_id uuid not null references public.listing_files(id) on delete cascade,
  downloaded_at timestamptz not null default timezone('utc', now())
);

create index download_history_user_date_idx
on public.download_history(user_id, downloaded_at desc);

alter table public.download_history enable row level security;

create policy "Users read their own download history"
on public.download_history for select to authenticated
using (user_id = auth.uid());

-- Inserts are intentionally server-only through the service-role download endpoint.
