# JunkBot

JunkBot is an independent gaming-content ecosystem with an Android app, Windows desktop app, public marketplace, creator portal, and moderation dashboard.

## Product principles
- Community publishing with review and moderation.
- Clear compatibility labels and honest installation instructions.
- Safe file handling: uploaded content is data, never executable code run by JunkBot.
- A built-in viewer for explicitly supported scenes and asset formats.
- No injection, patching, memory manipulation, or anti-cheat bypass of third-party game clients.

## Repository structure
- `apps/web` — public marketplace, creator portal, and admin web experience.
- `apps/mobile` — planned Android application.
- `apps/desktop` — planned Windows desktop application.
- `packages/shared` — shared types, validation, and API contracts.
- `docs` — product and engineering specifications.

## Current implementation
The first milestone is the responsive JunkBot website foundation. Marketplace data, authentication, creator publishing, moderation, storage, and viewer integration will be added in staged milestones.

## Development
The web app uses Next.js, React, and TypeScript.

```bash
npm install
npm run dev
```

See [docs/PRODUCT_SPEC.md](docs/PRODUCT_SPEC.md) and [docs/COMPATIBILITY.md](docs/COMPATIBILITY.md).

## Status
Early development. Features are not considered complete until implemented and tested.
