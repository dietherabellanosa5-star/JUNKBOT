-- Add creator-provided compatibility and installation guidance.
alter table public.listings
  add column if not exists supported_game_versions text not null default '',
  add column if not exists installation_instructions text not null default '';

alter table public.listings
  add constraint listing_supported_versions_length
    check (char_length(supported_game_versions) <= 500),
  add constraint listing_install_instructions_length
    check (char_length(installation_instructions) <= 8000);
