# Supplier marketplace · December 17, 2026

[Installation and supplier walkthrough](MARKETPLACE.md) · [Eight browser captures](MARKETPLACE.md#reproduce-the-acceptance-test) · [Migration 0010](../supabase/migrations/0010_marketplace.sql)

The inventory view previously required both a saved site and a visible catalogue entry. New genuine tenants correctly saw zero synthetic products and had no path to supply a first part. Inventory controls now always render. Drafts, independent review, approval, listing and stock verification are website operations. Earlier migrations and hosted infrastructure remain unchanged.

- Clean install with ONNXRUNTIME_NODE_INSTALL=skip npm ci --offline --no-audit passed (497 packages, ESLint deprecation and install script warnings). npm run model:prepare, npm run db:types, npm run lint, npm run typecheck and npm run build passed.
- npm test passed 22 tests across six Vitest files and the PGlite database integration suite. Twenty RLS tables and generated types checked. Covered tenant isolation, private sourcing, foreign warehouse denial, normalized duplicates, review authorization, self-review denial, terminal rejection, rollback, reservations, fulfilment and audit history.
- npm run test:race passed on disposable PostgreSQL 16. One buyer held three of five units, the other blocked then received insufficient stock. One accepted order, two available units.
- npm run e2e passed 17/17 in 1.3 minutes using production Next, local Auth double and PGlite. Existing desktop and mobile journeys passed. The additional desktop test created a genuine-mode test supplier with zero visible parts, sites and stock, saved business information and a site, read a synthetic label with English Tesseract, saved and submitted a draft, obtained corrections from another administrator account, resubmitted, received approval and published five units. A new factory searched by number and description, reported a breakdown, requested stock, accepted a quotation and reserved three units. Dispatch, receipt and recovery passed. Also imported two CSV drafts and saved a private unmet requirement. No fixture enrollment or SQL inserts supplied the genuine product or stock. Captured and reviewed eight screenshots from the isolated run.
- Actual 384-dimensional browser MiniLM on TST-782 took 1687 ms with one new catalogue vector and 1604 ms with zero new catalogue vectors on the subsequent description query. Existing fallback and bore conflict checks passed.
- Read-only npm run check:supabase passed. Auth settings returned 200 with email confirmation off. Anonymous parts SELECT returned expected 401/42501. No hosted migration, tenant workflow, Realtime delivery or deployment performed. Rehearse with migration 0010, an independent authorized administrator and separate accounts in staging. Evidence uses HTTPS links, stock uses EUR and six category templates are available. See the guide for limits and production precautions.

# Phase 5A · December 17, 2026

Implemented locally. [Workspace guide and setup](WORKSPACES.md) · [46 reviewed screenshots](screenshots/README.md). No migration beyond 0009, hosted writes, renames or deployment.

- Added @tesseract.js-data/eng@1.0.0 for same-origin English OCR. ONNXRUNTIME_NODE_INSTALL=skip npm ci --offline --no-audit passed with ESLint deprecation and install script warnings. npm run model:prepare, npm run db:types, npm run lint, npm run typecheck, npm test and npm run build passed. 19 Vitest tests across five files passed plus the 17-table PGlite integration suite.
- npm run test:race passed on local PostgreSQL 16. One concurrent reservation secured three units and the other failed for insufficient stock. Five on hand, three reserved, two available. npm run check:supabase returned Auth settings 200 with email confirmation off and expected anonymous parts denial 401/42501. No hosted tenant workflow tested.
- SG_SHOTS=1 npm run e2e passed 16/16 in 2.3 minutes against the production build using local Auth double and PostgreSQL via PGlite. Desktop and mobile exercised recovery, access controls and authentication. Landing, both overviews, search and inventory passed horizontal overflow checks at 375, 768, 1024, 1440 and 1920 pixels. Other captures at 1440.
- Real English OCR read LAB-B25 from a synthetic image. Verified editable output and invalid input handling. MiniLM produced 384 dimensions in 2512 and 2589 ms cold for six catalogue entries, with zero new catalogue embeddings on cached queries. Fallback and technical rejection tested. Map controls and popup tested with tiles blocked. Live tiles, GPS, hardware camera, physical devices and screen readers remain unverified.
- Rehearse with two staging accounts and restore mandatory email confirmation before production.

# Phase 4 · December 17, 2026

Local implementation and verification complete for the synthetic two-party workflow. [Apply only 0009 on top of 0008 and rehearse on staging](DEPLOYMENT.md#phase-4-rollout). Existing migrations and hosted demonstration records were left alone. Review supplier access to breakdown descriptions before rollout. Earlier milestones below describe their own schema versions.

- Clean install passed with ONNXRUNTIME_NODE_INSTALL=skip npm ci --offline --no-audit after optional native ONNX download attempts encountered DNS failure and timeout. Browser WASM remains enabled. npm reported an ESLint deprecation and install-script warnings. No dependency upgrades.
- npm run model:prepare, npm run db:types, npm run lint, npm run typecheck, npm test, npm run build and git diff --check passed. 19/19 Vitest tests in five files. The Node integration script applied 0001–0009 in PGlite, checked 17 RLS tables, previous workflows, isolation, revisions, expiry, exactly-once release, invalid transitions, technical rejection, rollback on an injected event failure, dispatch, issue reporting, receipt, audit and reopened database history.
- npm run test:race passed on a temporary native PostgreSQL 16 cluster. Two authenticated psql sessions contested five units. One blocked session was observed. A held three. B's four-unit acceptance failed with Insufficient stock. One reservation, one accepted quote and one still offered. Two available.
- npm run e2e passed 14/14 in 40.7 seconds using production Next, Chromium desktop and 375 px viewport, loopback Auth double and migrated PGlite. LAB-B25 three units at EUR 20, EUR 60 total, receipt and recovery persisted. Stock on hand/reserved moved 5/0 → 5/3 → 2/0. Desktop verified a Next restart on port 3102 while the database stayed running. Browser MiniLM produced 384 dimensions, six new catalogue embeddings in the first search and zero in the cached search. First search readings were 1598 and 1597 ms. LAB-B26 failed bore comparison. Blocked model resources exercised fallback.
- npm run check:supabase passed read-only. Auth settings returned HTTP 200 with email confirmation off. Anonymous parts access returned expected 401/42501. No hosted 0009 installation, authenticated hosted workflow, deployment, physical phone or remote CI run. No paid APIs. This is a staging candidate. Expiry is demand-driven, notifications need refresh, fulfilment and engineering validation require human input.

# Catalogue visibility · December 17, 2026

[Hosted diagnostic and enrollment](DEPLOYMENT.md#demo-catalogue-enrollment). New accounts previously saw an empty live catalogue while the test server always assigned demo mode. Local PostgreSQL verified 0008, all 106 synthetic entries, site preservation, operator-only enrollment and tenant isolation. The browser test now reproduces the empty state before explicit enrollment and verifies the six evaluation fixtures with real MiniLM and a two-party availability request. npm run db:types, lint, typecheck, npm test (15 Vitest plus PostgreSQL), production build and 14/14 Playwright tests (34.7 seconds) passed. Hosted read-only anonymous probes returned 401/42501 for all 15 tables and six RPCs. No authenticated tokens were available. Hosted location counts, membership flags and authenticated results remain unverified. No remote changes.

# Hackathon signup · December 17, 2026

Direct signup uses the session Supabase issues and prefills the onboarding name. [Demo setup and production rollback](DEPLOYMENT.md#hackathon-registration). No hosted settings were changed.

Local lint, strict type checking, 15 Vitest tests, PostgreSQL integration and the production build passed. Playwright passed 12/12 desktop and mobile tests in 43.5 seconds using the loopback Auth double and migrated PGlite. Covered direct signup, missing session denial, reload, duplicate email, login routing, logout, admin access and two-organization recovery with MiniLM. Live signup requires the dashboard toggle and remains untested.

# Phase 3 final integration · December 17, 2026

Reviewed 0001–0007 and replayed them on local PostgreSQL. No new SQL migration required. The read-only npm run check:hosted probe received the expected object-specific 401/42501 for 15 table projections and six RPCs (onboard, operations, catalogue, market, availability, import_stock). No missing object error surfaced. This does not prove schema parity, authenticated privileges or RLS behavior. The workspace has no test user sessions. Hosted authenticated reads, mutations and tenant isolation remain unverified. See [authorized checks](DEPLOYMENT.md#hosted-schema-and-tenant-checks). No hosted changes were made.

Replaced paid inference with a local Transformers.js worker. Verified the pinned quantized MiniLM model with genuine 384-dimensional embeddings in production Chromium. One run per viewport over six synthetic entries yielded:

| Chromium viewport | First query | Second query with catalogue cache |
| --- | ---: | ---: |
| Desktop | 2202 ms | 1742 ms |
| Mobile | 2580 ms | 1910 ms |

Worker times include loading and inference on localhost. The second query embedded zero new catalogue documents and still computed the query vector. The first sealed bearing suggestion scored 0.638 yet had a 26 mm bore against 25 mm required. Server evaluation correctly marked it incompatible. The hydraulic filter query returned LAB-F10 at 0.432. These observations do not establish model accuracy, real phone performance or deployment latency. The tests blocked model assets on the next search and completed the request using deterministic retrieval.

Clean offline npm ci with ONNXRUNTIME_NODE_INSTALL=skip, model:prepare, db:types, lint, typecheck, npm test (14/14 Vitest plus PostgreSQL integration), production build and npm run e2e (10/10 in 41.7 seconds) passed. The local browser journey used the Auth double and actual migrated PGlite functions. PostgreSQL isolation and snapshot persistence checks passed. npm reported optional installation-script warnings. No paid API calls, hosted deployment or Phase 4 changes. Earlier entries below describe previous milestones.

---

## Hosted connectivity follow-up

Read-only checks passed with both production and development environment loading. Auth returned HTTP 200 with matching project reference. The original anonymous parts HEAD returned 401. GET with limit=0 identified PostgreSQL 42501, permission denied for table parts. This matches the anonymous privilege revocation in 0002. No hosted changes, authenticated queries or business records were involved. See [connectivity check](DEPLOYMENT.md#read-only-supabase-connectivity).

# Phase 3 · December 16, 2026

[Migration and manual verification instructions](DEPLOYMENT.md#phase-3-setup) · [Architecture](ARCHITECTURE.md#recovery-engine) · [Database](DATABASE.md#phase-3-operations)

## Phase 3A
Local migrated PostgreSQL passed inventory add, change, count invalidation, delete, foreign tenant denial and report persistence. Type checking passed. UI walkthrough deferred to 3F.

## Phase 3B
PostgreSQL alias typo query passed with pg_trgm. Two Vitest cases passed across identifier separators, aliases and five technical tiers. Strict type checking passed.

## Phase 3C
Verified published cross-tenant projection in PostgreSQL. Three search tests passed including distance, shortfall, radius, conflict exclusion and repeat scoring. Type check passed.

## Phase 3D
Local stock shortfall rejection, request idempotency, sender and recipient visibility passed. Four search and impact unit cases and strict checks passed.

## Phase 3E
Strict type checking and 12 Vitest tests passed, including provider failure, cosine arithmetic, CSV validation and duplicate rows. Database batch rollback and retry passed. No real provider call, OCR recognition or external tile load verified.

## Phase 3F

- Installed dependencies and reran npm ci --offline --no-audit from the lockfile. Existing ESLint 9 deprecation warning and Tesseract optional postinstall notice remain.
- npm run db:types regenerated the schema and verified migrations 0001–0007. npm run lint and npm run typecheck passed. npm test passed 14 Vitest tests in four files and the standalone PostgreSQL integration script. npm run build passed with Next.js 16.5.2 and Webpack. git diff --check passed.
- PostgreSQL tests verified tenant scope, unauthenticated denial, unrelated organization denial, atomic CSV rollback, physical confirmation invalidation, request quantity recheck, replay and audit-protected writes. Reopening a PGlite data-directory snapshot preserved the supplier inbox request ID and message.
- npm run e2e passed 10/10 Chromium runs in 22.1 seconds using the Phase 2 local library path and one worker. The original public and account journeys passed. Desktop and mobile tests used different organization accounts with a loopback Auth double and actual migrated PGlite RPCs. Verified a 5-unit listing, report, search, conflict and missing evidence, 11.1 km distance, estimated EUR 550 net from test inputs, fallback on blocked tiles and invalid image, request submission and supplier inbox after reload. Early tests exposed deterministic seed UUID validation and selector issues, both corrected. Running browser workers and evaluation together caused resource-related timeouts. Isolated runs passed.
- Read-only hosted HEAD on the parts API returned HTTP 401. No hosted rows read or written. Hosted migrations, PostgREST grants, real Auth, production restart, live model, successful photo recognition, live tile delivery, deployment and CI remain unverified.

### Evaluation

Run npx vitest run tests/evaluation.test.ts --reporter=verbose --silent=false in isolation. Sample local measurement on 106 synthetic parts after initialization was 5.72 ms mean per catalogue query including PostgreSQL retrieval and in-process sorting. Eight manually labeled queries yielded Precision@5 0.225, Recall@5 1.0 and MRR 1.0. Fixed denominator five, one or two relevant labels per query. Pinned identity and embeddings were excluded. Four additional cases independently check conflicts, missing fields, unavailable and distant stock. These results are a small regression benchmark only. They do not measure hosted latency, AI accuracy or engineering fitness.

### Remaining work

The MVP reads bounded-demo-scale datasets as JSON, with linear semantic scans and no pagination. Add rate and payload limits for larger deployments, indexed retrieval, a verified reviewer administration workflow and production monitoring before opening the market. Verify staging grants and provider behavior first. Phase 4 should start with supplier confirmation and rejection, followed by atomic reservation and expiry, then fulfillment, notifications and reconciliation.

---

# Phase 2 · December 16, 2026

Added the [database foundation](DATABASE.md), generated types, server-verified account access, session cookie handling and atomic organization onboarding. Phase 1 remains available at /demo/factory and /demo/supplier. Live operational workflows are deferred.

## Verification

- npm ci --offline --no-audit installed from the lockfile. The existing ESLint 9 deprecation warning remains.
- npm run db:types generated lib/database.types.ts from the migrated embedded database.
- npm run lint and npm run typecheck passed.
- npm test passed 6 Vitest tests and the PostgreSQL integration script. Checks included 15 RLS tables, schema type drift, invalid stock, price, foreign keys, JSON shape, positive quantities, duplicate onboarding, unauthenticated and anonymous denial, three identities, shared reservations, member versus owner and notification isolation. Two seed runs produced 20 organizations, 100 parts, 200 listings and zero mappings.
- npm run build succeeded with Next.js 16.5.2 and Webpack.
- npm run e2e passed 8/8 Chromium tests across desktop and mobile against the production build. The test server used loopback ports 3100 and 3101 and the existing /tmp/sglibs Linux library path. Tests covered the original demo, protected redirects, registration, confirmation notice, failed and successful sign-in, onboarding, both workspace views, admin allow and deny, and logout.

Browser tests use a local Auth and REST double. PostgreSQL tests use PGlite with simulated Auth identities. No hosted project was changed. Email delivery, real token refresh, hosted PostgREST permissions, CI and deployment remain unverified.

## Apply to Supabase

1. Select the intended Supabase staging project and take a backup if it contains data. Open SQL Editor as project owner. Run the inspection query below. For an existing application, compare the profiles columns, Auth foreign key and read_own_profile policy with 0001 before continuing.
2. On a fresh project, run the complete [0001_profiles.sql](../supabase/migrations/0001_profiles.sql) once. Skip it if that exact migration was already applied. If the schema differs or some Phase 2 tables exist, reconcile that drift first.
3. In a new query, put BEGIN; before the entire [0002_network.sql](../supabase/migrations/0002_network.sql) and COMMIT; after it. Run together once. On error roll back and resolve the error before retrying. The migration preserves Phase 1 profiles. SQL Editor execution does not register CLI migration history. Do not replay these files with db push.
4. Repeat the inspection. Expect 15 matching tables with RLS true. Check that the public schema is exposed through the Data API and private is excluded. For synthetic data only, follow [optional seed instructions](DATABASE.md#optional-demo-fixtures).
5. For hackathon setup follow [demo registration](DEPLOYMENT.md#hackathon-registration). For production enable email/password, disable anonymous sign-ins, enable email confirmation, keep the confirmation link template and set Authentication → URL Configuration → Site URL to the correct application origin with /login (local development uses http://localhost:3000/login). After confirming, sign in with the password. The application does not exchange confirmation codes for automatic login.
6. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in ignored .env.local and the deployment environment. Restart npm run dev or redeploy. Keep private keys out of the app. Use only empty placeholders in the tracked example.
7. Register two test accounts in separate browser profiles, confirm their email if required, onboard distinct organizations, and verify each sees only its own organization on both workspace pages. Test logout, expired access-token refresh and admin denial. For a positive admin check, use trusted Supabase administration to set the boolean sparegrid_admin in app_metadata on a designated test account. Never use user_metadata or organization ownership for this grant. Remove test privileges afterwards.

```sql
select tablename, rowsecurity from pg_tables
where schemaname='public' and tablename in (
 'profiles','organizations','memberships','locations','part_categories',
 'parts','part_aliases','compatibility_rules','compatibility_mappings',
 'inventory','breakdowns','part_requests','reservations','notifications','audit_logs'
) order by tablename;
```

# Phase 1 · December 16, 2026

Started from an empty Git working tree. Added public landing, factory and supplier routes, shared components, loading, error and missing-page views, demo search, request chart, CI and setup documentation. All demo data is explicitly labeled. Industrial compatibility requires engineering validation.

## Local verification

- Installed dependencies with npm on Node 26.15.0. npm reported zero vulnerabilities. npm resolved ESLint 9.39.5, deprecated but within eslint-plugin-react's peer range. Revisit when the plugin supports ESLint 10.
- npm run lint passed without warnings. npm run typecheck passed with strict mode.
- npm test passed all four Vitest cases.
- npm run build passed with Next.js 16.5.2, Webpack and TypeScript 6.0.3. Next could not parse CLI configuration output on TypeScript 7 or 6. The build uses the TypeScript API. Turbopack worker port binding was blocked locally.

- npm run e2e passed both Chromium runs against the production server (desktop and 375px mobile). Checked navigation, filtering to two leads, supplier requests, chart bars and supplier page width. Local execution used LD_LIBRARY_PATH=/tmp/sglibs/usr/lib/x86_64-linux-gnu for missing NSS, NSPR and ALSA libraries. CI installs Chromium with system dependencies.

## Outstanding

The Supabase client and profile migration are scaffolding. No database, Auth session, Vercel deployment or hosted GitHub Actions run was verified. Next phase should test Auth and row isolation before connecting real requests and inventory. No live availability or AI matching is provided.

## Inventory hydration fix · December 17, 2026

The reported diff contained 25 extra fdprocessedid attributes. Client instrumentation removes that marker from form controls once before hydration. No global warning suppression. The recovery regression injects markers on a full inventory reload. Clean offline npm ci with optional native ONNX skipped, lint, typecheck, 19 Vitest tests, migrated PostgreSQL suite, production build, git diff --check and 14/14 production browser tests passed (54.1 seconds). Concurrent runs timed out under memory pressure and were repeated separately. A temporary development test that rewrote the HTML response stalled on filtering. A separate Next development check using direct DOM injection during parsing passed with no hydration warnings and a working catalogue filter. Both used local authentication doubles. The user's actual browser extension was not identified or tested.

## Factory demo hydration follow-up · December 17, 2026

The initial marker scan could miss late browser changes. Startup now observes form controls for fdprocessedid for ten seconds, including controls inserted during streaming. A direct /demo/factory test injects early and late markers, checks the console and submits a search. It passed in isolated Next development mode and both production Chromium viewports. Lint, typecheck, 19 Vitest tests, PostgreSQL integration, production build, 16/16 browser tests (50.2 seconds) and git diff --check passed. The original browser extension remains unidentified.

### Supplier runtime follow-up

Restarted Webpack dev after a missing loader and an unhandled Event rejection. Anonymous Chromium visits redirected to login without uncaught errors. Added supplier reload and page error checks in tests/routes.spec.ts. Both targeted desktop and mobile tests passed against the existing production build with local Auth. Original event source and hosted session remain unverified.

## Automated supplier publication verification · December 18, 2026

Inspected 0010 and the existing 0011 automatic publication path. Added 0012 to block punctuation-only product fields and blank technical text even through direct RPC. Existing migrations remain unchanged. MiniLM now drops obsolete in-memory documents and hides results from the previous catalogue or query while recomputing. Added database rollback checks and a misspelled website search with a MiniLM identity assertion.

The initial npm ci hit a native ONNX download failure. Offline npm ci with ONNXRUNTIME_NODE_INSTALL=skip passed. Lint, typecheck, 23 Vitest tests, the migrated PGlite suite (20 RLS tables, duplicate linking, conflicting specs, permission denials, tenant isolation and reservation guards), and production build passed. Playwright Chromium installation succeeded after allowing the cache lock. The first browser run failed to launch because Linux libraries were absent. Used temporary Ubuntu libraries for the retry. The separate PostgreSQL 16 race test passed with a local Unix socket after supplying temporary PostgreSQL binaries and allowing the socket. One buyer reserved three of five units and the competing four-unit reservation failed.

All 17 production Chromium tests passed in 1.5 minutes. The website-only marketplace flow passed in 21 seconds with local Auth and PGlite. A fresh supplier added a warehouse and published a bearing without intervention. A separate factory found it nearby by number, misspelled text and description. MiniLM encoded one new document and reused it twice. The flow checked application confirmation, completed the order, routed conflicting dimensions to review and linked the corrected submission. Hosted Supabase Auth, Realtime delivery and deployment were not exercised. Apply missing migrations in order through 0012 before deploying.

## Authenticated dashboard UI · December 18, 2026

Resolved order, report, notification and timeline labels using the current partition's catalogue in a presentation copy. Rendered the timestamp from orders.arrival as a date component directly, with an explicit missing-time fallback. Added product details and a preselected breakdown link on published listings. Adjusted dashboard sizing, wrapping and step layout. No SQL or transaction changes.

Local verification passed in order with offline npm ci (optional native ONNX download skipped), lint, typecheck, 23 Vitest tests, migrated PGlite integration suite, production build, Playwright Chromium install and 17/17 browser tests in 1.4 minutes. The isolated PostgreSQL 16 concurrency test also passed, with one competing reservation blocked. Tests used temporary Linux libraries and a local Auth double. Checked ETA present and absent, €60 quote, notification links and read state, selected breakdown part, suitability confirmation and stock deduction. Captured [18 screenshots](ui-verification/) using SG_UI=1 npm run e2e at 375, 768 and 1440 pixels. Discovery, incoming requests, notifications, quotation, reservation and dispatch passed document-width and generated-code checks at each size. No local blocker observed. Hosted services and other browser engines were not retested. No deployment.

## Phase 5B · Vercel release preparation · December 18, 2026

Reviewed project instructions, migration boundaries, production scripts, Supabase settings, Auth, Realtime, assets, build traces and public navigation. Added [release instructions](RELEASE.md), Vercel build settings, SVG icon, route metadata, error recovery, secure cookie settings on HTTPS and an active organization filter on the RLS-protected workspace timestamp channel. Updated the local membership fixture and tested membership-only read access and client write denial. No migration edits, hosted mutations, deployment, push or new dependencies.

- Offline npm ci using ONNXRUNTIME_NODE_INSTALL=skip installed 497 packages. npm reported ESLint 9 deprecation and lifecycle notices. Lint, typecheck, 23 Vitest tests and the PGlite suite covering 20 RLS tables passed. Separate PostgreSQL 16 concurrency test passed using temporary binaries. Buyer B blocked, then received insufficient stock. Five units on hand, three reserved, two available.
- Independent cold download into /tmp initially failed with restricted DNS. Retrying with network access verified all four pinned SHA-256 hashes. The resulting model and web runtime matched the local cache byte for byte. No native ONNX runtime or generated model/OCR directory appeared in Next function traces.
- npm run build used local test variables, Node 26.15.0 and Next 16.5.2. GNU time recorded 13.44 seconds and 964492 KiB maximum RSS for the cached build. RSS is not an aggregate container memory measurement. The Node 24 CI target was checked against package engines but not executed here. Playwright installed Chromium and ran npm run start with isolated loopback Auth, database and temporary Linux libraries. The initial asset check depended on Content-Length for a generated SVG HEAD response. It was corrected to inspect actual GET bytes. Both HTTPS tests passed with a temporary self-signed loopback certificate.
- The local Supabase settings had the expected HTTPS project URL and publishable-key formats. The sole Git revision and pending source files were checked for common credential patterns. No matches were found. Neither local configured value appeared in the 200 candidate files scanned. The private .env.local is ignored. Documentation file references and literal page links checked locally resolved. No live credentials were used for tests.
- Final production browser rerun passed 21/21 in 1.4 minutes. Confirmed asset bytes and MIME types, OCR, MiniLM 384-dimensional inference, cache reuse, blocked-model fallback, protected routes, HTTPS registration/login/logout, mobile layouts, demo navigation, fresh supplier publication and transaction completion. git diff --check passed.
- Still unverified here are actual Vercel packaging and CDN delivery, production-domain cookies and SMTP confirmation, hosted Realtime WSS delivery and real-device memory. Use the release checklist after authorization. No hosted configuration was changed.
