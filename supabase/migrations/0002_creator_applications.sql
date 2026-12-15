-- Creator application workflow. Roles remain admin-controlled.
create type public.creator_application_status as enum ('pending', 'approved', 'rejected');

create table public.creator_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  display_name text not null,
  portfolio_url text,
  content_types text[] not null default '{}',
  message text not null,
  status public.creator_application_status not null default 'pending',
  reviewer_id uuid references public.profiles(id) on delete set null,
  reviewer_note text,
  created_at timestamptz not null default timezone('utc', now()),
  reviewed_at timestamptz,
  constraint creator_application_name_length check (char_length(display_name) between 2 and 60),
  constraint creator_application_message_length check (char_length(message) between 30 and 2000),
  constraint creator_application_types check (cardinality(content_types) between 1 and 8)
);

create index creator_applications_review_queue_idx
on public.creator_applications (status, created_at asc);

alter table public.creator_applications enable row level security;

create policy "Users submit their own creator application"
on public.creator_applications for insert
with check (user_id = auth.uid() and status = 'pending' and reviewer_id is null and reviewed_at is null);

create policy "Applicants and admins view applications"
on public.creator_applications for select
using (user_id = auth.uid() or public.is_admin());

create policy "Admins review creator applications"
on public.creator_applications for update
using (public.is_admin())
with check (public.is_admin());

create policy "Admins delete creator applications"
on public.creator_applications for delete
using (public.is_admin());
