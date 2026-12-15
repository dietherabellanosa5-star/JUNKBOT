-- Expand Roblox marketplace categories beyond Studio-only creator assets.
-- Roblox experiences do not share a universal mod/shader loader. These categories
-- are for experience-specific resources and supported configuration guidance.
update public.categories set
  name = 'Creator Tools & Studio Plugins',
  description = 'Tools and plugins for authorized Roblox Studio creator workflows.'
where slug = 'roblox-plugins';

update public.categories set
  name = 'Experience Assets & Resources',
  description = 'Original, licensed assets intended for a named Roblox experience or for use by its authorized creator.'
where slug = 'roblox-models-assets';

update public.categories set
  name = 'Experience Scripts & Templates',
  description = 'Original source examples and templates for experience owners and authorized Roblox Studio projects; not client executors or exploit scripts.'
where slug = 'roblox-scripts-templates';

update public.categories set
  name = 'Experience UI & Audio',
  description = 'Original interface, HUD, sound, and music resources for experiences whose creators support importing them.'
where slug = 'roblox-ui-audio';

insert into public.categories (slug, name, description, sort_order, is_active) values
  ('roblox-experience-addons', 'Experience-Specific Add-ons', 'Community resources designed for a particular Roblox experience and usable only where that experience creator permits them.', 16, true),
  ('roblox-visual-guides', 'Graphics & Visual Guides', 'Experience-specific graphics configuration guides and visual settings recommendations. Not universal shader injectors or client modifications.', 17, true),
  ('roblox-game-guides', 'Game Guides & Presets', 'Guides, control layouts, accessibility presets, and configuration references for individual Roblox experiences.', 18, true)
on conflict (slug) do update set
  name = excluded.name,
  description = excluded.description,
  sort_order = excluded.sort_order,
  is_active = true;

create or replace function public.guard_listing_category_compatibility()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  category_slug text;
  expected_compatibility public.compatibility_kind;
begin
  if new.category_id is null then return new; end if;

  select slug into category_slug from public.categories where id = new.category_id;
  if category_slug is null then
    raise exception 'Selected category does not exist' using errcode = '23503';
  end if;

  if category_slug in (
    'minecraft-addons','behavior-packs','resource-packs','texture-packs',
    'shaders','worlds-maps','skins','sounds-music','ui-hud','animations'
  ) then
    expected_compatibility := 'minecraft_bedrock';
  elsif category_slug in (
    'roblox-plugins','roblox-models-assets','roblox-scripts-templates',
    'roblox-ui-audio','roblox-experience-addons','roblox-visual-guides','roblox-game-guides'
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
