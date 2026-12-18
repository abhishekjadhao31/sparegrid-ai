# PostgreSQL and identity

[Supplier marketplace](MARKETPLACE.md) supports immediate publication after automated checks, normalized duplicate linking and independent exception review in migration 0011. Earlier phase notes describe their original releases.

See [the application checklist](PROGRESS.md#apply-to-supabase) before installing. The migrations assume Supabase Auth, the standard API roles and a database owner able to enable pg_trgm. Keep private outside the exposed Data API schemas. The app needs only the public schema and publishable key.

## Data ownership

All 17 tables use UUID keys and creation and update timestamps. A trigger maintains updated_at. Row level security applies to the API roles. Anonymous access is denied, including authenticated anonymous sessions. The database owner bypasses RLS, so an SQL Editor query alone cannot demonstrate tenant isolation.

| Records | Read scope |
| --- | --- |
| profiles, memberships | Own identity and own memberships |
| organizations, locations, inventory, breakdowns, part_requests | Organization members |
| reservations | Members of either counterparty |
| quotations, request_events | No direct API reads. Participant projections through orders only |
| notifications | Addressed member only |
| audit_logs | Organization owners |
| part_categories, parts, part_aliases, compatibility_rules, compatibility_mappings | Shared catalogue for permanent authenticated users |

Client roles have no direct table writes. The public onboard RPC invokes a private, fixed-search-path function. It uses the caller's Auth ID, serializes setup for that ID and creates a profile if needed, organization, owner membership and audit event in a single transaction. It never accepts a role or existing organization ID. Only trusted operators may provision further memberships. The application uses the earliest membership. Organization kind (factory, dealer or workshop) describes the business and gives no platform privileges. The nullable Phase 1 profile organization_type is retained for legacy rows only.

An organization can appear on either side of a reservation. Composite foreign keys tie requests to their own breakdowns, breakdowns and inventory to their own locations, and both reservation parties to the same part. Prices use decimal amounts and three-letter currency codes. Available units equal on_hand minus reserved. A null last_confirmed_at means unconfirmed. Before any future reservation writes, implement an atomic stock and request allocation transaction. Phase 2 enforces row bounds but does not reconcile totals across reservations.

Part specifications and rule criteria are JSONB objects. Trigram indexes support code, name and alias lookup. A mapping is a candidate with evidence, never a certification. Industrial compatibility requires engineering validation.

## Optional demo fixtures

Run the entire [demo.sql](../supabase/demo.sql) once in the SQL Editor of an isolated demo project after migrating. Repeating it skips existing fixture IDs. It inserts no accounts or memberships. Inventory remains private. The public demo uses separate in-memory fixtures and needs no seed.

All organization names, sites, catalogue values, stock, prices and timestamps are synthetic. No sourced manufacturer or business information is included. DEMO labels and is_demo flags separate these records. Composite inventory keys prevent mixing demo and real organizations or parts. Do not import these fixtures into a live catalogue.

On a fresh seeded project the following returns 20, 100, 200 and 0.

```sql
select (select count(*) from public.organizations where is_demo) as organizations,
       (select count(*) from public.parts where is_demo) as parts,
       (select count(*) from public.inventory where is_demo) as listings,
       (select count(*) from public.compatibility_mappings) as mappings;
```

## Local schema checks

Run npm ci and npm run db:types to regenerate lib/database.types.ts. The project generator introspects migrated PGlite tables, columns, nullability, defaults and relationships. It models the current text-argument UUID-returning onboard RPC. Extend the generator for new function signatures or SQL types. No remote credentials are read. npm test checks the generated file for drift and executes the same migrations, fixtures and isolation assertions against a disposable PostgreSQL instance. The harness defines minimal auth.users, auth.uid(), auth.jwt() and API roles. It does not run Supabase services.

## Phase 3 operations

Apply [the deployment sequence](DEPLOYMENT.md#phase-3-setup). This migration series preserves the 15 tables and existing direct table policies. Existing listings start unpublished. Legacy reports without an identified part are retained but excluded from recovery. Use npm run db:types to regenerate the current typed columns and JSON RPC envelopes. The generator recognizes functions taking payload and returning JSONB in addition to onboard. Internal JSON shapes are modeled in lib/operations.ts, lib/search.ts and lib/ranking.ts.

| Migration | Scope |
| --- | --- |
| 0003_operations | Manufacturer fields, stock publication and fulfilment, report requirements, tenant selection, audited location and stock writes |
| 0004_search | Engineering evidence metadata, invoker-scoped trigram and alias search |
| 0005_market | Active listing projection for registered members outside the supplying organization |
| 0006_requests | Supplier, listing, request metadata, composite references, idempotency and scoped request projection |
| 0007_import | One transaction for up to 100 inserts, with per-row stock audit events |

Private tenant selection uses the earliest membership with a UUID tie-break. Definer functions pin an empty search path and derive identity from Auth. Direct writes stay revoked. Publishing intentionally shares exact site coordinates, site and organization names, listing and part IDs, condition, surplus, pricing, available quantity, fulfilment and timestamps with registered marketplace members in the same demo partition. The RPC returns all matching published listings before the application applies the radius. Do not publish confidential site coordinates.

Inventory available for enquiry equals on_hand minus reserved. Confirmation is a separate count action. Quantity, site or condition edits clear it. Other edits never advance it. Confirmation requires the current recorded count. Referenced inventory cannot be deleted. Deactivate it instead. Requests use the report quantity, deadline and urgency and lock the report and inventory before checking stock. Replays of the same breakdown/listing pair return the original request. No units are held. The legacy availability projection excludes the description. The Phase 4 orders projection shares the breakdown description, including for earlier enquiries. It excludes internal breakdown ID, machine name, downtime cost and buyer coordinates. User messages are visible to both parties. Listing site and condition in the inbox reflect the current listing.

Approved alternatives must have a documented directional mapping and matching category rule, authenticated reviewer profile reference and approval timestamp. Only trusted database administrators may record an authorized engineer's review. There is no approval interface or automatic verification of the reviewer's qualifications. The fixture scripts create no mappings. Industrial compatibility requires engineering validation.

The baseline demo.sql remains 20 organizations, 100 parts and 200 listings. evaluation.sql separately adds six synthetic parts and one alias. Never apply these fixtures to production. Existing baseline stock lacks confirmed publication consent and stays inactive.

### Final integration

No new migration or database extension is needed for browser embeddings. See [hosted verification](DEPLOYMENT.md#hosted-schema-and-tenant-checks). Anonymous denial tests establish access restrictions at the grant layer. They do not exercise authenticated row policies.

### 0008 catalogue access

New organizations remain live by default. The operations RPC from 0003 reads parts whose is_demo matches the active organization's flag. Empty SQL aggregates return null. The search RPC from 0004 runs later and follows the source part. 0005 and 0006 also require the same partition. 0007 delegates to operations. Migration 0008 aligns authenticated parts, aliases and compatibility mapping reads with the active organization via RLS. The private enrollment function uses invoker privileges and is revoked from API roles. See [enrollment](DEPLOYMENT.md#demo-catalogue-enrollment). No seed data is copied into the live partition.

## Phase 4 transactions

Migration 0009 extends part_requests, reservations and notifications and adds quotations and request_events. New tables have RLS enabled with direct access revoked. The orders(jsonb) security definer uses an empty search path, explicit authenticated execution and private.tenant(). The request must belong to the active requester or supplying organization. Private helpers are unavailable to API roles. The existing availability RPC remains the creation path. Original records stay in place.

| From | Actor and operation | Result |
| --- | --- | --- |
| open | Supplier confirms count | confirmed, no hold |
| confirmed or quoted | Supplier offers full quantity or replaces terms | quoted, old offer superseded |
| confirmed or quoted | Supplier refreshes count | unchanged |
| quoted | Factory requests revision or offer expires | confirmed, old offer declined or expired |
| open, confirmed or quoted | Supplier rejects with reason | rejected |
| quoted | Factory declines | rejected |
| quoted | Factory accepts the exact current revision | reserved and held |
| reserved | Supplier finishes preparation | ready |
| open through ready | Factory cancels | cancelled, release any hold |
| reserved or ready | Expiry reconciliation | expired, release hold |
| ready | Supplier dispatches | dispatched, hold fulfilled |
| dispatched | Supplier reports handover | delivered |
| delivered | Factory reports discrepancy | issue |
| delivered or issue | Factory confirms full receipt | completed |
| completed | Factory confirms machine recovery once | completed, recovery and breakdown resolution stamped |

Legacy closed requests remain terminal. One enquiry per breakdown and listing is retained, including after cancellation. A fresh report is needed to retry the same pairing. Only one reserved or later purchase per report is permitted. Other enquiries may be cancelled separately. Quote revisions have a unique sequence per request. Only one offered or accepted version is allowed. The database generates the numeric total from quantity times unit price plus charges. Accepted terms remain historical even if a hold later expires.

Writers lock the breakdown, then inventory, then related requests and terms. Listing reconciliation serializes on the same inventory lock. Acceptance checks both organizations' demo partition, current unexpired terms, unresolved report, physical and request confirmations within 24 hours, active stock and application attestation. It repeats catalogue, rule, dimensional and trusted mapping checks. Dispatch and receipt repeat technical checks. A conditional update increments reserved only within available quantity. Unique request/listing and quotation references prevent duplicate allocation. Any failed event write rolls back the whole transaction.

Available equals on hand less reserved. Held stock blocks count, site, condition, deletion and unpublishing changes. Cancellation and expiry update only held rows and subtract reserved once. Dispatch reduces both quantities once and clears count freshness. Receipt changes neither. Duplicate transitions fail or leave stock unchanged. Explicit count refresh is repeatable. Recovery benefit is hourly cost times conventional hours less elapsed workflow hours, minus extra cost. This is an estimate in EUR.

New holds default to 24 hours. A database operator can set the PostgreSQL setting sparegrid.hold_hours for new sessions, bounded to 1–720 whole hours. Existing expiry timestamps stay fixed. There is no scheduler. A participant can use Release expired holds after refresh. The sweep action reconciles due holds on their affected listings in UUID order. Request actions also sweep the selected listing under lock before allocating. Failed transactions roll back their sweep. Pure reads and discovery can show old availability until reconciliation. Expired offers cannot be accepted and are marked expired on the next action. All chronology uses database timestamps displayed in UTC.
