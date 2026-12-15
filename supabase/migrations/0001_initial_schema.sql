-- JunkBot initial database schema (Supabase / PostgreSQL)
-- Apply through the Supabase SQL editor or Supabase CLI after creating a project.

create extension if not exists pgcrypto;

create type public.account_role as enum ('user', 'creator', 'admin');
create type public.listing_status as enum ('draft', 'pending_review', 'published', 'rejected', 'unlisted', 'removed');
create type public.compatibility_kind as enum ('junkbot_viewer', 'roblox_studio_asset', 'external_resource', 'documentation');
create type public.report_status as enum ('open', 'reviewing', 'resolved', 'dismissed');

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  display_name text not null default 'JunkBot User',
  avatar_url text,
  bio text not null default '',
  role public.account_role not null default 'user',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint username_format check (username is null or username ~ '^[a-zA-Z0-9_]{3,24}$'),
  constraint bio_length check (char_length(bio) <= 500)
);

create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.guard_profile_role()
returns trigger language plpgsql security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role and not public.is_admin() then
    raise exception 'Only an administrator can change account roles';
  end if;
  return new;
end;
$$;

create trigger profiles_updated_at before update on public.profiles
for each row execute function public.set_updated_at();
create trigger profiles_guard_role before update on public.profiles
for each row execute function public.guard_profile_role();

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'full_name', ''), 'JunkBot User')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text not null default '',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now())
);

create table public.listings (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles(id) on delete restrict,
  category_id uuid references public.categories(id) on delete set null,
  slug text not null unique,
  title text not null,
  short_description text not null default '',
  description text not null default '',
  cover_image_path text,
  compatibility public.compatibility_kind not null,
  supported_platforms text[] not null default '{}',
  status public.listing_status not null default 'draft',
  rejection_reason text,
  published_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint listing_title_length check (char_length(title) between 3 and 90),
  constraint listing_short_description_length check (char_length(short_description) <= 180),
  constraint listing_description_length check (char_length(description) <= 12000)
);

create index listings_public_browse_idx
on public.listings (status, category_id, published_at desc);

create trigger listings_updated_at before update on public.listings
for each row execute function public.set_updated_at();

create table public.listing_versions (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  version text not null,
  changelog text not null default '',
  min_app_version text,
  created_at timestamptz not null default timezone('utc', now()),
  unique (listing_id, version)
);

create table public.listing_files (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  version_id uuid not null references public.listing_versions(id) on delete cascade,
  storage_path text not null unique,
  original_filename text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 524288000),
  sha256 text,
  scan_status text not null default 'quarantined'
    check (scan_status in ('quarantined', 'clean', 'rejected')),
  created_at timestamptz not null default timezone('utc', now())
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  body text not null default '',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (listing_id, user_id),
  constraint review_body_length check (char_length(body) <= 2000)
);

create table public.favorites (
  user_id uuid not null references public.profiles(id) on delete cascade,
  listing_id uuid not null references public.listings(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (user_id, listing_id)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete restrict,
  listing_id uuid not null references public.listings(id) on delete cascade,
  reason text not null,
  details text not null default '',
  status public.report_status not null default 'open',
  created_at timestamptz not null default timezone('utc', now()),
  constraint report_details_length check (char_length(details) <= 3000)
);

create table public.moderation_actions (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references public.profiles(id) on delete restrict,
  listing_id uuid references public.listings(id) on delete set null,
  report_id uuid references public.reports(id) on delete set null,
  action text not null,
  notes text not null default '',
  created_at timestamptz not null default timezone('utc', now())
);

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.listings enable row level security;
alter table public.listing_versions enable row level security;
alter table public.listing_files enable row level security;
alter table public.reviews enable row level security;
alter table public.favorites enable row level security;
alter table public.reports enable row level security;
alter table public.moderation_actions enable row level security;

create policy "Profiles are publicly readable"
on public.profiles for select using (true);
create policy "Users update their own profile"
on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

create policy "Active categories are publicly readable"
on public.categories for select using (is_active or public.is_admin());
create policy "Admins manage categories"
on public.categories for all using (public.is_admin()) with check (public.is_admin());

create policy "Published listings are public; owners and admins can view drafts"
on public.listings for select
using (status = 'published' or creator_id = auth.uid() or public.is_admin());
create policy "Creators create their own listings"
on public.listings for insert
with check (creator_id = auth.uid() and status = 'draft' and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'creator'));
create policy "Creators update their own unpublished listings"
on public.listings for update
using (creator_id = auth.uid() and status in ('draft', 'rejected') or public.is_admin())
with check (creator_id = auth.uid() and status in ('draft', 'pending_review', 'rejected') or public.is_admin());
create policy "Admins manage listings"
on public.listings for all using (public.is_admin()) with check (public.is_admin());

create policy "Versions visible for published listings or owner"
on public.listing_versions for select
using (
  exists (select 1 from public.listings l where l.id = listing_id
    and (l.status = 'published' or l.creator_id = auth.uid() or public.is_admin()))
);
create policy "Listing owners and admins manage versions"
on public.listing_versions for all
using (exists (select 1 from public.listings l where l.id = listing_id and (l.creator_id = auth.uid() or public.is_admin())))
with check (exists (select 1 from public.listings l where l.id = listing_id and (l.creator_id = auth.uid() or public.is_admin())));

create policy "File metadata visible only after publication or to owner/admin"
on public.listing_files for select
using (
  scan_status = 'clean' and exists (
    select 1 from public.listings l where l.id = listing_id and l.status = 'published'
  )
  or exists (select 1 from public.listings l where l.id = listing_id and (l.creator_id = auth.uid() or public.is_admin()))
);
create policy "Listing owners and admins manage file metadata"
on public.listing_files for all
using (exists (select 1 from public.listings l where l.id = listing_id and (l.creator_id = auth.uid() or public.is_admin())))
with check (exists (select 1 from public.listings l where l.id = listing_id and (l.creator_id = auth.uid() or public.is_admin())));

create policy "Reviews are public"
on public.reviews for select using (true);
create policy "Authenticated users create their own reviews"
on public.reviews for insert with check (user_id = auth.uid());
create policy "Users update their own reviews"
on public.reviews for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Users or admins delete reviews"
on public.reviews for delete using (user_id = auth.uid() or public.is_admin());

create policy "Users manage their own favorites"
on public.favorites for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "Users create reports"
on public.reports for insert with check (reporter_id = auth.uid());
create policy "Reporters and admins can view reports"
on public.reports for select using (reporter_id = auth.uid() or public.is_admin());
create policy "Admins manage reports"
on public.reports for update using (public.is_admin()) with check (public.is_admin());

create policy "Only admins view moderation actions"
on public.moderation_actions for select using (public.is_admin());
create policy "Only admins create moderation actions"
on public.moderation_actions for insert with check (admin_id = auth.uid() and public.is_admin());

insert into public.categories (slug, name, description, sort_order) values
  ('mods-addons', 'Mods & Add-ons', 'Gameplay extensions and community creations.', 1),
  ('resource-packs', 'Resource Packs', 'Textures, materials, and visual assets.', 2),
  ('shaders', 'Shaders', 'Visual presets for supported viewers.', 3),
  ('sounds-music', 'Sounds & Music', 'Audio packs and scene soundtracks.', 4),
  ('animations', 'Animations', 'Motion, effects, and character assets.', 5),
  ('worlds-scenes', 'Worlds & Scenes', 'Maps and compatible 3D environments.', 6)
on conflict (slug) do nothing;
