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
- [x] Add sorting controls (newest and title).
- [x] Add server-side pagination.
- [x] Display approved, clean image uploads as listing previews and detail-page media.
- [ ] Add creator-selected cover-image management.
- [ ] Add listing moderation and creator publishing end-to-end tests.

## M2 — Creator Hub
- [x] Creator application and administrator review workflow.
- [x] Creator dashboard for application and listing status.
- [x] Private quarantine upload endpoint with file validation and per-account quota.
- [x] Create private creator listing drafts with category and compatibility metadata.
- [x] Reopen and edit own draft or rejected listings.
- [x] Create version records with changelog and minimum viewer version.
- [x] Add creator UI for version file uploads through the private quarantine API.
- [x] Add guarded creator submission workflow with file scan-attestation checks.
- [x] Show submission action and status in creator dashboard.
- [x] Collect supported game versions and installation/import instructions.
- [ ] Deploy and test Supabase authentication and storage in a dedicated test project.

## M3 — Moderation and file safety
- [x] Protected admin review and upload quarantine dashboards.
- [x] Add pending listing review queue with version and scan details.
- [x] Add admin approve/reject actions with moderation audit records.
- [x] Require valid clean scan attestations before publishing.
- [x] Private storage and signed-download gate.
- [x] Scanner attestation database guard and fenced worker claims.
- [x] ClamAV/archive scanner worker implementation and automated archive tests.
- [ ] Deploy the scanner stack on a trusted server.
- [ ] Verify real ClamAV connectivity, signatures, and end-to-end scan outcomes.
- [x] Add authenticated listing reports with reason validation and account-level rate limits.
- [x] Add copyright-concern submission and administrator review queue (community report, not a formal legal notice).
- [x] Add creator appeals for rejected/removed listings and audited administrator decisions.
- [x] Record report, copyright, and appeal decisions in the moderation audit log.
- [ ] Add formal legal takedown intake and verified claimant workflow with appropriate legal review.
- [ ] Add IP-level abuse controls, moderation analytics, incident procedures, and end-to-end tests.

## M4 — User library
- [x] Save and remove favorites; view a personal saved-listings page.
- [x] User-created collections for organizing saved listings.
- [x] Private download history with sign-in required for downloads.
- [x] Update notifications when saved content receives a new version.
- [x] Listing ratings and reviews with published-listing and creator-self-review restrictions.

## M5 — Clients and viewer
- [ ] Android app.
- [ ] Windows desktop app.
- [ ] Supported file manager and viewer prototype.
- [ ] Compatibility tests and security review.

## Release gate
No public upload/download launch until production authentication, authorization, storage access controls, malware scanning, archive inspection, moderation, privacy documentation, and security testing have been verified. The scanner code and CI tests do not mean the scanner is deployed or active.
