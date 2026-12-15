# JunkBot quarantine scanner

This is a separate private worker, not part of the public Next.js app.

## Requirements

- Docker Engine with Docker Compose.
- A Supabase project with migrations 0001 through 0009 applied in order.
- A server-only Supabase service-role key.
- Outbound network access from ClamAV so it can download signature updates.
- Enough RAM and disk for ClamAV signature databases and scanning.

## Run

Create a private environment file named `.env.scanner` in the repository root. Do not commit it:

```env
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
```

Start the scanner:

```sh
docker compose --env-file .env.scanner -f docker-compose.scanner.yml up -d --build
docker compose -f docker-compose.scanner.yml logs -f scanner
```

The service-role key is available only inside the private worker container. Never expose it to the browser, public website, client app, or logs. Keep this compose stack on a trusted server; do not publish the ClamAV TCP port to the internet.

## Processing behavior

1. The worker claims one quarantined upload at a time through the service-role-only `claim_quarantined_files` RPC. Claims use row locks, expire after 15 minutes, and carry unique fencing tokens. Processing one file per claim keeps sequential scans within the lease window. A worker whose lease expires cannot overwrite a newer worker's scan result.
2. It downloads each object from the private `listing-quarantine` bucket and verifies both the byte count and SHA-256 digest against upload metadata.
3. ClamAV scans the verified bytes through its private INSTREAM socket.
4. ZIP, MCPACK, and MCADDON files receive a no-extraction archive preflight. It rejects traversal paths, absolute paths, duplicate names, symbolic links, encrypted entries, nested archives, special filesystem entries, too many entries, oversized expansion, and extreme compression ratios.
5. Only when ClamAV reports clean and required archive inspection passes does the worker set the file to clean. Infected or structurally rejected uploads are marked rejected. Service errors remain quarantined and are retried up to five times. When the retry budget is exhausted, the next worker poll marks the record rejected (never clean); the private object remains for an administrator to remove from the upload quarantine page.
6. The database guard accepts scan-state changes only from the service role and independently checks the attestation fields before allowing clean status.

## Operational notes

- Keep ClamAV definitions updated. Monitor ClamAV and worker logs and alert if the scanner is unhealthy.
- The official ClamAV container applies `CLAMD_CONF_*` environment variables to `clamd.conf`; this stack sets `StreamMaxLength` to 60 MB, `MaxFileSize` to 60 MB, and `MaxScanSize` to 300 MB. Check container startup logs and run an end-to-end test to confirm the effective values. ClamAV recommends provisioning around 4 GB of RAM for its signature databases.
- The worker never extracts archives or executes uploaded content.
- Archive preflight is a structural safety check, not a guarantee that a mod is compatible or trustworthy. Human moderation and rights review are still required.
- Automatic retries stop after five attempts. Investigate failures before retrying through a trusted server-side maintenance process.
- The scanner is not active until an operator deploys this stack, applies the migrations, and verifies a harmless test file and a standard antivirus test fixture in a non-production test project.
