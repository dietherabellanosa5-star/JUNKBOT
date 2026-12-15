-- Creator-controlled image preview ordering and soft removal.
alter table public.listing_files
  add column if not exists preview_order integer not null default 0,
  add column if not exists preview_hidden boolean not null default false;

alter table public.listing_files
  add constraint listing_files_preview_order_nonnegative
  check (preview_order >= 0);

create index if not exists listing_files_public_previews_idx
  on public.listing_files (listing_id, preview_hidden, preview_order, created_at)
  where mime_type in ('image/png', 'image/jpeg', 'image/webp');
