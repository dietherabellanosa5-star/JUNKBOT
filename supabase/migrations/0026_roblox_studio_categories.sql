-- Add separate Roblox Studio creator-content categories.
insert into public.categories (slug, name, description, sort_order, is_active) values
  ('roblox-plugins', 'Roblox Studio Plugins', 'Studio plugins and creator productivity tools for authorized Roblox Studio workflows.', 12, true),
  ('roblox-models-assets', 'Roblox Models & Assets', 'Original models, meshes, textures, decals, and other creator assets for Roblox Studio.', 13, true),
  ('roblox-scripts-templates', 'Roblox Scripts & Templates', 'Source scripts, example systems, and project templates intended for use inside Roblox Studio.', 14, true),
  ('roblox-ui-audio', 'Roblox UI & Audio', 'Original interface, HUD, sound, and music assets for Roblox Studio projects.', 15, true)
on conflict (slug) do update set name=excluded.name, description=excluded.description,
  sort_order=excluded.sort_order, is_active=true;
