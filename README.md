# JunkBot

JunkBot is an independent gaming-content marketplace project for discovering, publishing, reviewing, and managing community-made game resources.

## Current status

**Early development — not publicly launched.** The Next.js website code and creator/moderation workflows are in the repository, but production deployment, live Supabase verification, and launch QA are still outstanding. The Android and Windows applications have not been implemented yet.

Do not treat a feature as launch-ready until it has been built and tested against a configured test backend.

## Repository layout

- `app/` — Next.js App Router pages and API routes for the marketplace, library, creator portal, reports, notifications, and admin tools.
- `components/` — shared React components.
- `lib/` — Supabase clients and shared application helpers.
- `supabase/migrations/` — ordered database schema, security, and workflow migrations.
- `scanner/` — archive inspection tests and malware-scanner worker.
- `docs/` — product specification, compatibility policy, backend setup, and development roadmap.
- `.github/workflows/web-ci.yml` — automated scanner tests, TypeScript check, and website build.

## Implemented website areas

The repository includes the responsive marketplace landing page, published-listing library and detail pages, account features, creator application/dashboard and listing workflows, moderation and appeals, report tracking, and in-app notifications. Availability of these features depends on correct Supabase configuration and applying the required migrations.

## Planned applications

- **Android:** browse, save, download, manage, and preview supported content.
- **Windows:** desktop content management and supported viewer experience.

These clients are planned work; no installable APK or Windows installer is currently provided by this repository.

## Development

Requirements: Node.js 22 and npm.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Set the Supabase project URL and anon/publishable key in `.env.local`. Keep the service-role key server-only. See [docs/BACKEND_SETUP.md](docs/BACKEND_SETUP.md), [docs/PRODUCT_SPEC.md](docs/PRODUCT_SPEC.md), and [docs/COMPATIBILITY.md](docs/COMPATIBILITY.md).

Run the checks used by CI:

```bash
python -m unittest discover -s scanner -p 'test_*.py'
npx tsc --noEmit
npm run build
```

## Safety and compatibility

Uploaded content is treated as data, not executable code. JunkBot does not inject into, patch, hook, modify memory of, or bypass protections in third-party game clients. Roblox-related content must use authorized workflows and clearly state whether it is intended for Roblox Studio, JunkBot's own viewer, or an external tool.

See [docs/COMPATIBILITY.md](docs/COMPATIBILITY.md) for the full policy.

## Launch requirements

Before public uploads and downloads are enabled, configure and verify production authentication, authorization, private storage, malware scanning, moderation, privacy documentation, and security controls. The scanner code and CI tests do not mean the scanner is deployed or active.
