-- Prevent duplicate pending creator applications from the same account.
create unique index creator_applications_one_pending_per_user_idx
on public.creator_applications (user_id)
where status = 'pending';
