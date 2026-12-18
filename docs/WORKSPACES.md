# SpareGrid AI workspace guide

## Run locally

Use Node 24, npm and the existing Supabase project with migrations 0001–0011. Follow the [marketplace guide](MARKETPLACE.md) to install the submission flow. Use the existing ignored .env.local with NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. For a fresh environment follow [deployment](DEPLOYMENT.md). Never use privileged credentials in the app.

```bash
ONNXRUNTIME_NODE_INSTALL=skip npm ci
npm run model:prepare
npm run dev
```

Visit http://localhost:3000. The predev and prebuild commands stage the browser worker, WebAssembly runtime and English OCR weights from locked npm packages in ignored public/ocr. The optional native runtime is unnecessary. MiniLM uses its existing separate model check and deterministic fallback. Label recognition reads printed English text locally. Users review the transcription before submitting a search. A submitted query appears in the URL. Avoid confidential text.

## Navigation

Use the workspace selector in the top bar to switch views for the same organization. The account menu contains Settings and Sign out. Use Find a page or the sidebar to move between tasks. The bell shows five recent alerts and links to the whole inbox. Refresh for changes made by another user.

| Task | Route |
| --- | --- |
| Factory overview | /factory |
| Search, photo and map | /factory/recovery?tab=search |
| Breakdown history | /factory/recovery |
| Guided report | /factory/recovery?tab=new |
| Factory orders | /factory/recovery?tab=orders |
| Supplier overview | /supplier |
| Inventory, import and edits | /supplier/inventory |
| Incoming requests | /supplier/inventory?tab=orders |
| Quotes, holds and fulfilment | /supplier/inventory with tab=quotes, holds or dispatch |
| Sites, inbox, analytics and account | Either operational route with tab=locations, notifications, analytics or settings |
| Visitor samples | /demo/factory and /demo/supplier |

1. Save a site in Locations. Select a point on the map, choose current location explicitly, or enter coordinates. Browser location and camera support depend on device permissions and HTTPS or localhost. A published listing shares its precise site. The existing schema stores site name and coordinates.
2. In the supplier view open My inventory → Add inventory. Filter the catalogue and explicitly select LAB-B25 in an enrolled sample workspace. Publish five units at EUR 20 and use Manage to confirm the count. Existing holds limit edits.
3. In factory search, try a code, natural language or a label image. Browsing requires no breakdown. Select Use in breakdown or Report breakdown, then enter machine details, select the part, check specifications, request three units, choose a site and a future UTC deadline, and review. An exact match still requires engineering validation.
4. Find recovery options for the report. Compare eligible results and inspect Why this match. The score measures recovery priority. Similarity measures text relevance. Distances are straight-line. Contact the selected supplier only after reviewing the information shared.
5. In Incoming requests open the request, confirm stock and prepare a quotation. Open the notification in the factory view. Review and accept only after application validation. The supplier marks it ready, dispatches and reports handover. Confirm receipt and record recovery in the factory order. See [accounting rules](DATABASE.md#phase-4-transactions).
6. Historical breakdowns stay in the Resolved tab. The backend has no general breakdown editing or cancellation operation. Request cancellation follows the existing order state machine.

## Optional sample organization rename

The previously reported names amazon and google are hosted user records, absent from the local seed files. The app does not rewrite names or infer a company's status from its name. No hosted record was queried or renamed for this procedure.

Only an authorized project owner should perform this optional change, outside the app, after backing up the database and confirming both organizations with their owners. In Supabase SQL Editor first inspect the candidates. Do not continue if identification is ambiguous.

```sql
select id, name, kind, is_demo
from public.organizations
where is_demo and lower(name) in ('amazon','google');
```

Replace both placeholders with the reviewed UUIDs. Run the block with ROLLBACK first. Check both returned rows. Only after separate approval rerun with COMMIT in place of ROLLBACK. This preserves all identifiers, membership, flags and references. Names are fictional display labels. No new RPC, policy or migration is involved.

```sql
begin;
do $$
declare
  n integer;
begin
  with targets(id,old_name,new_name) as (values
    ('<factory-uuid>'::uuid,'amazon','Vortex Manufacturing'),
    ('<supplier-uuid>'::uuid,'google','Vortex Industrial Supplies')
  ), changed as (
    update public.organizations o set name=t.new_name
    from targets t
    where o.id=t.id and o.is_demo and lower(o.name)=t.old_name
    returning o.id, t.old_name, t.new_name
  )
  insert into public.audit_logs(organization_id,event,details)
  select id,'sample.organization_renamed',
         jsonb_build_object('previous',old_name,'name',new_name,'operator',current_user)
  from changed;
  get diagnostics n = row_count;
  if n <> 2 then raise exception 'Expected two matching sample organizations'; end if;
end $$;
select id,name,is_demo from public.organizations
where id in ('<factory-uuid>'::uuid,'<supplier-uuid>'::uuid);
rollback;
```

## Scope and verification

The server uses the existing authenticated operations and orders projections in parallel. Counts are computed from returned tenant records. These APIs return whole collections. Large deployments should add a scoped aggregate projection and server-side pagination after database review. No new search index or privileged API was introduced. Inventory pagination currently runs in the browser. Freshness warnings use a 24-hour operating window. New holds and release still use database time. Report and order actions remain authenticated.

For screenshots run the production build, install Playwright Chromium and run SG_SHOTS=1 npm run e2e. This uses loopback test accounts and an isolated database. Tests block external tiles, so the captured maps show the offline fallback. See [screenshots](screenshots/) and [verification results](PROGRESS.md).
