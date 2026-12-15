-- Keep moderation writes on the audited SECURITY DEFINER RPC paths.
-- Creator appeals retain authenticated INSERT access under their own-listing RLS policy.
-- Reports and copyright concerns are submitted through validated rate-limited RPCs.

revoke insert, update, delete on table public.reports
  from anon, authenticated;

revoke insert, update, delete on table public.copyright_reports
  from anon, authenticated;

revoke update, delete on table public.creator_appeals
  from anon, authenticated;

revoke insert, update, delete on table public.moderation_actions
  from anon, authenticated;

revoke insert, update, delete on table public.creator_moderation_events
  from anon, authenticated;

-- Explicitly retain the creator appeal submission path.
grant insert on table public.creator_appeals to authenticated;
