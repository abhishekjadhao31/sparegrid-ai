# SpareGrid AI

[Supplier marketplace setup and website walkthrough](docs/MARKETPLACE.md) · Requires migrations through 0012.

Industrial spare parts discovery, reservation and recovery.

**Judges** can open `/demo/factory` and search for `6205-2RS`, then switch to `/demo/supplier`. Both views use labeled fixtures and require no credentials. They do not write orders or access live inventory.

**Release operators** should start with the [Vercel runbook](docs/RELEASE.md) for exact Git commands, HTTPS Auth settings, asset delivery and the launch checklist. The [deployment reference](docs/DEPLOYMENT.md) includes historical staging instructions. Existing projects should verify migration history before applying anything.

[Workspace guide](docs/WORKSPACES.md) · [Screenshot gallery](docs/screenshots/) · [Verification](docs/PROGRESS.md)

Run `ONNXRUNTIME_NODE_INSTALL=skip npm ci` and `npm run dev`, then visit [localhost](http://localhost:3000). Select **Find spare parts**, enter **6205-2RS**, and compare the two sample leads. Switch to the supplier dashboard to review sample demand.

All sample data is explicitly labeled. Industrial compatibility requires engineering validation.

[Product scope](docs/PRD.md) · [Architecture](docs/ARCHITECTURE.md) · [Deployment](docs/DEPLOYMENT.md) · [Progress](docs/PROGRESS.md)

For Phase 2 accounts see [Supabase setup](docs/PROGRESS.md#apply-to-supabase) and [database and seed instructions](docs/DATABASE.md).

## Phase 3 · Recovery

Authenticated inventory and recovery use PostgreSQL. Apply the [Phase 3 setup and two-organization walkthrough](docs/DEPLOYMENT.md#phase-3-setup). Keep demo and live organizations separate. The public demo remains independent of Supabase.

- Suppliers use /supplier/inventory for locations, stock, CSV imports, physical count confirmations and incoming enquiries.
- Factories use /factory/recovery to report a breakdown, find nearby listings, compare evidence, estimate downtime and send an availability enquiry.
- A listing reports database stock. An enquiry never reserves or buys a part. Engineering validation is mandatory.

See [search and ranking](docs/ARCHITECTURE.md#recovery-engine), [database controls](docs/DATABASE.md#phase-3-operations) and [verification](docs/PROGRESS.md). Reproduce the local search evaluation with `npx vitest run tests/evaluation.test.ts --reporter=verbose --silent=false`.

### Phase 3 final integration

Run `npm run model:prepare` after installing dependencies for checksum-verified local MiniLM assets. Search descriptions on /factory/recovery?tab=search to see browser-computed related parts alongside the server's technical checks. No paid AI account is required. See [model deployment](docs/DEPLOYMENT.md#free-minilm-assets) and [read-only hosted checks](docs/DEPLOYMENT.md#hosted-schema-and-tenant-checks).

Keep email confirmation enabled in production. Use the [public sample walkthrough](docs/RELEASE.md#judge-access) without creating accounts.

## Phase 4 · From enquiry to recovery

The two private workspaces now share persistent quotations, stock holds, dispatch records, receipt confirmation, notifications and recovery timelines. Existing projects on 0008 need [one migration and a staging check](docs/DEPLOYMENT.md#phase-4-rollout). No reseeding is needed. Use synthetic data for demonstrations. Suppliers see the breakdown description when a request is sent. Keep sensitive plant information out of that field.

Stock moves at dispatch. Database availability can lag physical counts and unswept expiry. See [transaction rules](docs/DATABASE.md#phase-4-transactions) and [verification status](docs/PROGRESS.md). No payment, logistics or AI subscription is required.
