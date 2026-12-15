# JunkBot Development Roadmap

## M0 — Website foundation
- [x] Establish product and compatibility specifications.
- [x] Create responsive dark-green marketplace landing page.
- [x] Set up the Next.js application and continuous integration workflow.
- [x] Create the initial Supabase schema and category seeds.
- [x] Add server-side Supabase client support.
- [x] Connect the homepage featured section to published database listings.
- [x] Connect library search, category filters, and listing detail pages to published database listings.
- [ ] Deploy the website and configure production environment variables.
- [ ] Complete responsive, accessibility, and real-device QA.

## M1 — Marketplace
- [x] Publicly browse published listings only.
- [x] Search published listings by title, category, creator, and description.
- [x] Filter by categories present in the live catalog.
- [x] Open database-backed listing detail pages.
- [x] Show useful empty and backend-unavailable states.
- [ ] Add sorting controls and pagination.
- [ ] Add real listing cover images and preview media.
- [ ] Add listing moderation and creator publishing end-to-end tests.

## M2 — Creator Hub
- [x] Creator application and administrator review workflow.
- [x] Creator dashboard for application and listing status.
- [x] Private quarantine upload endpoint with file validation and per-account quota.
- [x] Create private creator listing drafts with category and compatibility metadata.
- [x] Reopen and edit own draft or rejected listings.
- [x] Create version records with changelog and minimum viewer version.
- [x] Add creator UI for version file uploads through the private quarantine API.
- [ ] Add listing submission checks and moderation remediation guidance.
- [ ] Add creator submission status and clear remediation guidance.
- [ ] Deploy and test Supabase authentication and storage in a dedicated test project.
- [ ] Add creator submission status and clear remediation guidance.

## M3 — Moderation and file safety
- [x] Protected admin review and upload quarantine dashboards.
- [x] Private storage and signed-download gate.
- [x] Scanner attestation database guard and fenced worker claims.
- [x] ClamAV/archive scanner worker implementation and automated archive tests.
- [ ] Deploy the scanner stack on a trusted server.
- [ ] Verify real ClamAV connectivity, signatures, and end-to-end scan outcomes.
- [ ] Complete reports, takedowns, appeals, audit review, and incident procedures.

## M4 — User library
- [ ] Favorites and collections.
- [ ] Download history and update notifications.
- [ ] Ratings and reviews with abuse controls.

## M5 — Clients and viewer
- [ ] Android app.
- [ ] Windows desktop app.
- [ ] Supported file manager and viewer prototype.
- [ ] Compatibility tests and security review.

## Release gate
No public upload/download launch until production authentication, authorization, storage access controls, malware scanning, archive inspection, moderation, privacy documentation, and security testing have been verified. The scanner code and CI tests do not mean the scanner is deployed or active.
