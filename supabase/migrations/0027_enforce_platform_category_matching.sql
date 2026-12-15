-- Enforce platform/category separation at the database boundary.
create or replace function public.guard_listing_category_compatibility()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  category_slug text;
  expected_compatibility public.compatibility_kind;
begin
  if new.category_id is null then
    return new;
  end if;

  select slug into category_slug
  from public.categories
  where id = new.category_id;

  if category_slug is null then
    raise exception 'Selected category does not exist' using errcode = '23503';
  end if;

  if category_slug in (
    'minecraft-addons','behavior-packs','resource-packs','texture-packs',
    'shaders','worlds-maps','skins','sounds-music','ui-hud','animations'
  ) then
    expected_compatibility := 'minecraft_bedrock';
  elsif category_slug in (
    'roblox-plugins','roblox-models-assets','roblox-scripts-templates','roblox-ui-audio'
  ) then
    expected_compatibility := 'roblox_studio_asset';
  else
    return new;
  end if;

  if new.compatibility is distinct from expected_compatibility then
    raise exception 'This category requires compatibility type %', expected_compatibility
      using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists listings_category_compatibility_guard on public.listings;
create trigger listings_category_compatibility_guard
before insert or update of category_id, compatibility on public.listings
for each row execute function public.guard_listing_category_compatibility();
