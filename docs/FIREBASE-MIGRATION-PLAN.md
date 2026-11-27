# Archived TIMOZA Firebase proposal — superseded by Supabase

On 26 November 2026 the user selected the dedicated Supabase project `sbgltlkcubgwfsxrdeln`. Its official MCP OAuth connection and two read-only tools were verified. This document is historical context, not an active setup or implementation instruction. Do not create or configure Firebase resources for TIMOZA.

The repository audit found no Firebase SDK, backend implementation, Firestore rules or Firebase migrations. Supabase remains the implemented provider. No Firebase code needed removal. The provider-independent requirements below remain relevant: SQLite, IndexedDB, durable outbox, conflict review, workspace isolation, preserved UUIDs, verification/recovery, and honest live-test status. Firebase UID conversion, Firestore paths, Spark quotas and Mumbai placement are obsolete proposals. See `DEVELOPMENT-AUDIT.md` and `ARCHITECTURE.md` for current decisions. Never use SMSA or Rabeya-Wahed Biddaniketan resources.

## Historical proposed setup — do not execute

1. Install the official Firebase plugin offered in Codex, then complete its authentication flow. Complete Google authentication in Google's own sign-in window. Never send a password, OAuth token, refresh token or service-account JSON in chat. If the plugin requires local developer authentication, use the official Firebase CLI browser-based `firebase login` flow; do not use legacy pasted CI tokens.
2. Create a new Firebase project with display name **TIMOZA** and a unique project ID. Do not attach an existing Google Cloud project. Keep it on **Spark**, with no billing account or trial-credit billing link. Google Analytics is unnecessary for this application and can be disabled during setup.
3. Use the confirmed permanent Firestore location: `asia-south1` (Mumbai). A database's location cannot be changed in place.
4. Create one default Cloud Firestore **Standard edition / Native mode** database in production mode, initially denying client access. Do not use open test-mode rules. No Cloud Storage, Cloud Functions, Cloud Run, scheduled functions, paid extensions or billing-dependent services are required for initial Auth and sync.
5. Enable Firebase Authentication **Email/Password**. Configure verification and password-reset emails, authorized domains and action-link URLs for local development and the approved web URL. Developer Google sign-in is separate from TIMOZA's email/password login.
6. Register a Web app named TIMOZA. Use its public Firebase client configuration in local environment variables. No Admin SDK private key or service-account file belongs in React, Electron renderer, Git or a public artifact.
7. Bind every tool/CLI operation explicitly to the new TIMOZA project ID and this repository. Do not list, select, inspect or alter the user's other projects. Verify Spark/no billing before applying service configuration. Deployment of the web application remains separately approval-gated.
8. Review/apply only TIMOZA's Firestore rules and indexes, then configure the local applications. Do not assume a Google account connection means the backend is already configured.
9. Run emulator rules/Auth tests and then real-account verification and two-client synchronization tests. Only those results can establish that the Firebase integration works.

## Repository inventory before changes

| Area                   | Existing Supabase-specific code/configuration                                                    | Planned treatment after confirmation                                                                                                                                         |
| ---------------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dependency             | `package.json`, `pnpm-lock.yaml`: `@supabase/supabase-js` (resolved 2.119.2)                     | Replace with modular Firebase client SDK; update lockfile                                                                                                                    |
| Client initialization  | `apps/web/src/cloud.ts`, `.env.example`                                                          | Replace Supabase URL/key initialization with Firebase app/Auth/Firestore configuration                                                                                       |
| Authentication         | `apps/web/src/Auth.tsx`, `App.tsx`, `Settings.tsx`                                               | Replace Supabase Session/Auth APIs with Firebase Auth state, verification, recovery, password update and sign-out                                                            |
| Cloud transport        | `packages/sync/src/index.ts`                                                                     | Replace `SupabaseTransport` and SQL RPC calls; retain the provider-independent queue/conflict engine                                                                         |
| SQL backend            | `supabase/migrations/20261125223631_timoza_initial.sql`, `config.toml`, `seed.sql`                         | Retire from active deployment; retain a clearly labelled reference if useful. No remote SQL deletion or migration is needed because no TIMOZA Supabase project was connected |
| Server push            | `supabase/functions/deliver-reminders/index.ts`, function Deno configuration/lock                | Retire Supabase delivery integration; account for Spark's server execution limits separately                                                                                 |
| Subscription write     | `packages/notifications/src/index.ts`, push controls in Settings                                 | Replace Supabase table upsert with a user-owned Firestore registration if FCM is enabled later                                                                               |
| Browser/build security | `apps/web/index.html` CSP, `apps/web/vite.config.ts` vendor chunk                                | Replace Supabase domains/chunk matching with the required Firebase endpoints, keeping CSP restricted                                                                         |
| Backend tests          | `tests/integration/postgres-security.test.ts`, `scripts/test-cloud-smoke.mjs`, cloud smoke tests | Replace PostgreSQL/RLS and Supabase-specific checks with Firebase emulator and configured SDK tests                                                                          |
| Test tooling           | `@electric-sql/pglite`, Deno check, `tsconfig.json` exclusions                                   | Remove if no longer used; add only necessary Firebase emulator/rules test tooling                                                                                            |
| Documentation/CI       | README, setup, architecture, security, deployment, validation, `.github/workflows/ci.yml`        | Update provider, setup, verification and cost limitations; preserve accurate historical test distinctions                                                                    |

An important indirect dependency is the assumption that account IDs are UUIDs. `packages/types/src/index.ts`, `packages/core/src/engine.ts`, `packages/core/src/backup.ts`, and `apps/desktop/src/main.ts` validate owner IDs as UUIDs, and default settings IDs currently reuse the owner ID. Firebase UIDs are strings rather than necessarily UUIDs. Owner-ID validation and deterministic settings IDs must change while keeping task/event IDs as UUIDs. Existing guest workspace IDs and data must remain readable.

## Architecture retained and adapted

- SQLite stays in Electron main. Dexie/IndexedDB stays the canonical web offline store. The shared domain and repository abstraction remain.
- Local writes and the durable outbox still commit before any network request. Firestore transactions are used only when connected; offline transaction failure must leave the local operation retryable.
- Store cloud records under user-scoped paths such as `/users/{firebaseUid}/tasks/{taskUuid}`, with equivalent collections for categories, series, events, notes, reminders and settings.
- Use transactionally written operation receipts and version checks for idempotency and compare-and-swap. A transaction retry must compare the cloud version against the original queued base version, then return an explicit conflict instead of replacing a concurrent edit.
- Keep both drafts in the existing conflict review UI. Do not rely on a background Firestore last-write-wins cache to replace the application outbox.
- Firestore Security Rules enforce authenticated ownership, validated document fields, parent ownership, version increments, operation receipt consistency and immutable event history. Verified-email gating must be reflected in both the UI and rules.
- Use incremental changes/listeners and persisted server cursors. The current full-table polling transport must not be copied into Firestore, where every fetched document consumes reads.
- Local guest workspaces remain separate from signed-in workspaces unless an explicit, reviewable data-transfer flow is chosen. Signing in must not silently reassign local data to a new account.

## Spark limits and reminders

Spark can support the initial email/password Auth and Firestore sync within its quotas. Current Standard Firestore no-cost allowances include 1 GiB storage, 50,000 reads/day and 20,000 writes/day. Linking a billing account automatically changes the project to Blaze, so no billing link is permitted without explicit approval.

FCM itself has a no-cost offering, but automatic sending needs a trusted server. Deploying Cloud Functions requires Blaze. Therefore the initial Spark-only implementation can keep native reminders while the desktop app runs in the tray and browser reminders while the web app is active. Automated per-deadline push with every client closed requires a separately approved trusted scheduler/backend. It must remain explicitly pending rather than being presented as working or silently enabling billing.

## Acceptance before claiming Firebase complete

- Real registration, verification email, login, logout, password recovery, session refresh and account isolation.
- Firestore rules tests for unauthenticated reads, cross-account reads/writes, malformed documents, immutable events and stale versions.
- A task created on web appears on desktop, and a desktop change returns to web under the same account.
- Offline creation/edit/completion survives reload/restart; reconnect drains the outbox exactly once.
- Concurrent edits preserve both drafts and exercise local, remote and merged resolutions.
- Recurring occurrences do not duplicate across clients. Backup/restore and existing local data remain intact.
- Quota errors remain visible and retryable. No billing upgrade, production publication or unrelated-project operation occurs.

## Official references

- [Firebase pricing plans](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans)
- [Firebase pricing and quotas](https://firebase.google.com/pricing)
- [CLI browser authentication](https://firebase.google.com/docs/cli)
- [Firestore locations](https://firebase.google.com/docs/firestore/locations)
- [Firestore transactions](https://firebase.google.com/docs/firestore/manage-data/transactions)
- [Firebase public API keys and authorization](https://firebase.google.com/docs/projects/api-keys)
- [Cloud Functions billing requirement](https://firebase.google.com/docs/functions/get-started)
- [Trusted FCM server environment](https://firebase.google.com/docs/cloud-messaging/server-environment)
