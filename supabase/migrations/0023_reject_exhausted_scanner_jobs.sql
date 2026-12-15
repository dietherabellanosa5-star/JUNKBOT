-- Exhausted scanner jobs must not remain silently stuck in quarantine forever.
-- They are rejected (never released) and remain visible in the admin queue for
-- explicit private-object removal. This runs whenever the trusted worker polls.

drop function if exists public.claim_quarantined_files(integer);

create function public.claim_quarantined_files(p_limit integer default 5)
returns table (
  id uuid,
  storage_path text,
  original_filename text,
  size_bytes bigint,
  sha256 text,
  scanner_claim_token uuid
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Only the scanner service may claim uploads';
  end if;

  -- A lease older than 15 minutes is eligible for retry. Once the retry budget
  -- is exhausted, reject the record and leave object deletion to admin review.
  update public.listing_files f
  set scan_status = 'rejected',
      scanner_claimed_at = null,
      scanner_claim_token = null,
      scanner_last_error = coalesce(
        nullif(f.scanner_last_error, ''),
        'Scanner retry limit reached; administrator cleanup required.'
      )
  where f.scan_status = 'quarantined'
    and f.scanner_attempts >= 5
    and (f.scanner_claimed_at is null
      or f.scanner_claimed_at < now() - interval '15 minutes');

  return query
  with candidates as (
    select f.id
    from public.listing_files f
    where f.scan_status = 'quarantined'
      and f.malware_scan_status in ('pending', 'error')
      and f.scanner_attempts < 5
      and (f.scanner_claimed_at is null
        or f.scanner_claimed_at < now() - interval '15 minutes')
    order by f.created_at asc
    for update skip locked
    limit least(greatest(coalesce(p_limit, 5), 1), 10)
  ),
  claimed as (
    update public.listing_files f
    set scanner_claimed_at = now(),
        scanner_claim_token = gen_random_uuid(),
        scanner_attempts = f.scanner_attempts + 1,
        scanner_last_error = null
    from candidates c
    where f.id = c.id
    returning f.id, f.storage_path, f.original_filename, f.size_bytes,
              f.sha256, f.scanner_claim_token
  )
  select claimed.id, claimed.storage_path, claimed.original_filename,
         claimed.size_bytes, claimed.sha256, claimed.scanner_claim_token
  from claimed;
end;
$$;

revoke all on function public.claim_quarantined_files(integer) from public, anon, authenticated;
grant execute on function public.claim_quarantined_files(integer) to service_role;
