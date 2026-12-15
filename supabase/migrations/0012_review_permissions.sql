-- Reviews are limited to published listings and cannot be submitted by the listing creator.
drop policy if exists "Authenticated users create their own reviews" on public.reviews;
drop policy if exists "Users update their own reviews" on public.reviews;

create policy "Users review published listings they do not own"
on public.reviews for insert to authenticated
with check (
  user_id = auth.uid()
  and exists (
    select 1 from public.listings l
    where l.id = listing_id
      and l.status = 'published'
      and l.creator_id <> auth.uid()
  )
);

create policy "Users update their own eligible reviews"
on public.reviews for update to authenticated
using (
  user_id = auth.uid()
  and exists (
    select 1 from public.listings l
    where l.id = listing_id
      and l.status = 'published'
      and l.creator_id <> auth.uid()
  )
)
with check (
  user_id = auth.uid()
  and exists (
    select 1 from public.listings l
    where l.id = listing_id
      and l.status = 'published'
      and l.creator_id <> auth.uid()
  )
);

create index if not exists reviews_listing_created_idx
on public.reviews (listing_id, created_at desc);
