# Supplier-driven marketplace

Ordinary genuine listings can be published directly from the website. No sample data, enrollment or reviewer is required for a clean submission. Automated validation and administrator review never certify engineering compatibility.

## Install once

1. Back up the target and rehearse in staging. Use the existing [setup](DEPLOYMENT.md) for migrations 0001 through 0009 on a clean project. Skip previously installed files. No seed files are necessary. If an existing genuine catalogue contains duplicate manufacturer and part-number pairs, reconcile them with the catalogue owner first. The migration stops on conflicts and never merges orders or stock.
2. Install [0010_marketplace.sql](../supabase/migrations/0010_marketplace.sql) only if missing. From 0010, apply [0011_automated_publication.sql](../supabase/migrations/0011_automated_publication.sql) followed by [0012_submission_fields.sql](../supabase/migrations/0012_submission_fields.sql). From 0011, apply only 0012. The new trigger rejects punctuation-only identity, description, profile and material fields on submission or approval. In the intended project open Supabase → SQL Editor → New query and paste each entire migration separately from BEGIN through COMMIT as the database owner. Run once. Deploy the matching UI after successful installation. Leave RLS enabled. No seed, stock reset, per-product SQL or new credentials are needed. Existing pending submissions remain unpublished until their supplier explicitly requests validation or a reviewer acts.
3. For exception handling only, choose an independent, trusted reviewer with a verified identity. The reviewer should sign up and onboard a separate organization first. Reuse an existing administrator if available. Otherwise an operator may provision the role once using the following SQL after replacing the placeholder with the verified Auth user UUID. This grants global product review authority. Never assign it to an unverified address or use editable user metadata. Verify exactly one returned row. Sign out and back in to refresh the claim.

```sql
update auth.users u
set raw_app_meta_data = coalesce(u.raw_app_meta_data,'{}'::jsonb)
                       || '{"sparegrid_admin":true}'::jsonb
where u.id = '<verified-reviewer-uuid>'::uuid
  and exists (select from public.profiles p where p.id=u.id)
returning u.id;
```

4. Check the installation. Expect the products function, false for anonymous execution, true for authenticated execution and three RLS-enabled tables. When the publication is missing, the workspace still supports refresh. Enable only workspace_updates for change signals in the project's publication settings if needed.

```sql
select to_regprocedure('private.products_v10(jsonb)'), has_function_privilege('authenticated','private.products_v10(jsonb)','execute') as must_be_false;
select to_regprocedure('public.products(jsonb)'),
 has_function_privilege('anon','public.products(jsonb)','execute'),
 has_function_privilege('authenticated','public.products(jsonb)','execute');
select relname,relrowsecurity from pg_class where relnamespace='public'::regnamespace
 and relname in ('product_submissions','sourcing_needs','workspace_updates');
select tablename from pg_publication_tables
where pubname='supabase_realtime' and tablename='workspace_updates';
```

5. With Node 24 and npm, keep NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY for the same project in ignored .env.local. Set both before building. Stop any running development process before reinstalling dependencies. Run from the repository root.

```bash
ONNXRUNTIME_NODE_INSTALL=skip npm ci
npm run model:prepare
npm run check:supabase
npm run dev
```

Open [localhost](http://localhost:3000). The connectivity command checks public settings and anonymous denial only. Re-enable email confirmation before real production use. Use HTTPS outside localhost for secure browser APIs.

## Website walkthrough

1. Register a supplier and create a dealer or workshop. In Supply overview expand **Business information** to record capabilities and service area. Owners can also edit this in Settings. Any organization can switch workspaces.
2. Save a shop or warehouse via **Locations** or start at [Add product](http://localhost:3000/supplier/inventory?tab=stock&add=1). Pick a point or enter coordinates, save and return to **My inventory → Add product**. Publication shares exact site coordinates with network members.
3. Search the catalogue by maker or number. For an existing definition, select it, enter stock and save the listing. For a new item choose **New product**. **Scan label** runs English OCR locally. Check the extracted text before using it as the manufacturer number. Optional evidence is supplied as HTTPS photo and datasheet links. Use shareable, non-secret URLs. No file hosting is included.
4. Enter the manufacturer, part number, name, category, description and measurements in the displayed units. Supply quantity, EUR unit price, condition, warehouse and whole fulfilment hours. **Save draft** keeps the definition private. Check **Publish stock and exact site coordinates** and select **Validate and save listing** for immediate publication. Leaving it unchecked creates an inactive listing. CSV supports 50 product drafts or 100 listings for existing definitions per import.
5. **Automated validation passed** means the submitted fields met the rules. Newly created catalogue definitions display **Supplier declared**. An identical category and specification set for the same normalized manufacturer and number reuses the existing definition. Existing stock for the same warehouse, part and condition must be edited via **Manage**.
6. **Review required** keeps inventory unpublished and explains the issue. Use **Withdraw for correction** or submit evidence to an independent reviewer. The **Administration** page lists exceptions. Reviewers can request corrections, reject or approve eligible exceptions. They cannot overwrite an existing definition or approve their own organization. Reviewed products display **Administrator reviewed**. Activate a manually reviewed listing from **Product submissions**. Use **Manage** to edit stock, unpublish or remove eligible listings. Confirm physical stock before quoting.
7. In a separate factory account save a location and use **Find spare parts**. Search by number, description or label and narrow by category, distance and availability. Save unmatched requirements privately for your organization. These are not sent to suppliers. Select the product for a breakdown, enter machine details and requirements, find recovery options, verify engineering suitability and request availability.
8. The supplier confirms availability and sends a quotation. The factory accepts and reserves. The supplier prepares, dispatches and reports handover. The factory confirms receipt and records recovery. Refresh the page if changes do not appear.

## Data and safety

- The original inventory gate required both a site and at least one visible part. The operations RPC correctly partitions stock and parts by organization mode. A new genuine organization could never supply the first product because only existing part IDs were accepted. Migration 0010 keeps this boundary and adds an independent submission path.
- Migration 0011 moves the 0010 implementation into a private function and revokes direct client execution. The authenticated products RPC uses its original permission, stock, warehouse and category checks. It serializes normalized identities with a transaction advisory lock and keeps the unique index as a backstop. Case, whitespace, underscores and hyphens are ignored for manufacturer and number matching. A different category or specification set remains pending. Supplier inputs never overwrite an existing definition.
- Supported measurements use fixed units in the field names. Numeric inputs outside 0.000001 through 1000000 in those units, or a bore at least as large as the outer diameter, require correction. These input limits are not engineering tolerances. Missing category rules, explicit disputes, placeholder identities and URLs in product text trigger review. Malformed submissions are rejected. The checks do not verify manufacturer identity, resolve disputes or approve compatibility mappings. Changes to shared specifications require separate trusted catalogue governance.
- Creating or reusing a part and writing the listing through operations occurs in one transaction. A failed listing rolls back the submission and any new part. A positive available balance and active publication are required for discovery. The existing request and reservation RPCs still check fit, evidence for substitutions, stock and quote state. Acceptance requires explicit engineering suitability confirmation and recent physical confirmation.
- The supplier's business information is visible to reviewers. Sourcing needs are tenant-private. RLS protects opaque workspace_updates markers triggered by inventory, submission and notification changes. Order transitions generate notifications for the parties. HTTPS clients refresh authorized server data on these signals and periodically every 90 seconds when visible, outside open dialogs and focused forms. Realtime is an acceleration mechanism. Clients never reserve or approve locally.
- Exact and fuzzy retrieval run against newly loaded catalogue data. MiniLM embeds the current descriptions on the next text search, with 500-item batches, content-keyed memory caching and browser persistence for up to 500 entries. Large cold searches can exceed the 45-second worker timeout. Deterministic results remain available. Similarity has no authorization or engineering role.
- The current interface loads the matching catalogue partition and review queue as JSON. Introduce server pagination for large deployments. Six specification templates and EUR pricing are available. Evidence links are external and require manual inspection. Keep privileged metadata and data access under operator control.

## Reproduce the acceptance test

After the build, run `npx playwright install chromium` if needed, then `SG_SHOTS=1 npm run e2e -- --project=marketplace`. The test uses a disposable PostgreSQL-compatible PGlite database, loopback Auth double, synthetic test identities and a separately authorized reviewer. It creates all business records through the website in the non-demo partition. Synthetic evaluation records in the other partition remain inaccessible. No hosted accounts or writes are needed. The factory completes its order before the reviewer signs in. The test then submits a conflicting bore, requests corrections and checks that corrected stock links to the existing entry.

[Onboarding](marketplace/onboarding.png) · [Empty inventory](marketplace/empty.png) · [Product choices](marketplace/add.png) · [Submission](marketplace/submission.png) · [Conflict](marketplace/conflict.png) · [Review](marketplace/review.png) · [Published inventory](marketplace/published.png) · [Discovery](marketplace/discovery.png) · [Completed recovery](marketplace/completed.png)
