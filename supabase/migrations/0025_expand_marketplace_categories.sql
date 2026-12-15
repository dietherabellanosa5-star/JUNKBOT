-- Add an explicit compatibility label for Minecraft Bedrock content.
alter type public.compatibility_kind add value if not exists 'minecraft_bedrock';

-- Expand the public catalog taxonomy for the Minecraft Bedrock-style marketplace.
insert into public.categories (slug, name, description, sort_order, is_active) values
  ('minecraft-addons', 'Minecraft Add-ons', 'Combined Bedrock add-on packages with clearly documented game-version support.', 1, true),
  ('behavior-packs', 'Behavior Packs', 'Bedrock behavior packs that define supported entity, item, and gameplay behavior.', 2, true),
  ('resource-packs', 'Resource Packs', 'Bedrock resource packs for textures, models, sounds, and visual assets.', 3, true),
  ('texture-packs', 'Texture Packs', 'Texture-focused packs for supported Bedrock versions.', 4, true),
  ('shaders', 'Shaders & Visuals', 'Visual enhancements with explicit device and renderer compatibility notes.', 5, true),
  ('worlds-maps', 'Worlds & Maps', 'Bedrock worlds and maps with clear import instructions.', 6, true),
  ('skins', 'Skins & Character Packs', 'Original character skins and compatible skin collections.', 7, true),
  ('sounds-music', 'Sounds & Music', 'Audio replacements and original music packs.', 8, true),
  ('ui-hud', 'UI & HUD Packs', 'Interface and HUD resource packs.', 9, true),
  ('animations', 'Animations & Particles', 'Supported animation and particle resources.', 10, true),
  ('tools-guides', 'Tools & Guides', 'Utilities, templates, and documentation for creators.', 11, true)
on conflict (slug) do update set name=excluded.name, description=excluded.description,
  sort_order=excluded.sort_order, is_active=true;
