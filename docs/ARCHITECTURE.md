# Architecture

[Supplier marketplace](MARKETPLACE.md) supports immediate publication after automated checks, normalized duplicate linking and independent exception review in migration 0011. Earlier phase notes describe their original releases.

One Next.js App Router deployment serves /, /demo/factory and /demo/supplier alongside private routes. Server components render the public shells. Client components isolate React Hook Form, Zod validation and Recharts. Tailwind and a locally maintained shadcn/ui Button share navy, teal and amber styling.

lib/demo.ts holds explicitly labeled demo records. Search uses case-insensitive substrings over part numbers and names in preset distance order. Distances are fictional. Industrial compatibility requires engineering validation.

## Persistence boundary

Server actions validate credentials and onboarding fields with Zod. Each request creates a Supabase SSR client. Next Proxy refreshes cookies on protected paths and prevents shared caching. Pages independently validate the user with Auth and query membership under RLS. The onboarding action repeats identity verification. Logout ends the local session.

/factory and /supplier accept any onboarded organization. /admin requires a server-verified boolean app_metadata.sparegrid_admin. This page grants no database bypass. Keep authorization checks close to each new protected page and mutation. See [database ownership](DATABASE.md) for policy scope.

## Recovery engine

The public demo continues to use fixtures. Private pages call authenticated PostgreSQL functions from Next server components. Mutation actions validate FormData with Zod and call transactional functions under the user's identity. The definition of eligibility is conservative. No unreviewed substitution can be requested through the results UI.

### Retrieval and review

1. Select an existing catalogue part in the breakdown. Its identity remains pinned during subsequent searches. Text is trimmed, case folded and whitespace collapsed. Punctuation remains significant. Manufacturer plus number, number alone, catalogue code and aliases provide independent evidence. A number alone cannot establish identity across manufacturers.
2. PostgreSQL compares pg_trgm similarity over codes, names, numbers and aliases and word similarity over names. Scores at least 0.30 qualify. Name tokens longer than three characters and explicit millimetre bore terms also retrieve candidates. A separate browser worker orders related catalogue entries by cosine similarity. Catalogue ordering uses a 10 point exact identifier or alias bonus, 1 point for a matching dimension term, then trigram score, then code. This order has no authority over technical status.
3. Merge source specifications with explicit report requirements. Only structured requirements constrain eligibility. A natural-language dimension is a retrieval hint. Check every key, category and required fields in lib/search.ts plus compatibility_rules.criteria.required. Both units and values must agree. Positive numeric values are required for recognized dimension and rating keys. Missing data or an unresolved manufacturer identity prevents ranking. A hard conflict overrides identity, a reviewed mapping and semantic evidence. Operator-managed mappings require evidence, reviewer profile and approval time. Alternatives without an applicable documented approval stay outside the ranking. No machine suitability is certified.
4. Filter published stock from other organizations in the same demo partition. Haversine uses a spherical Earth radius of 6371 km. Exclude quantity shortfall and distances beyond 25, 50, 100 or 250 km. Only eligible exact and approved groups are scored, with exact first. Expired deadlines are excluded. Lead time is supplier-entered fulfilment before transport. No driving or traffic estimates are inferred.

### Scoring

Scores within each eligible group are additive points, not probabilities. Use database time for a consistent snapshot. See lib/ranking.ts for adjustable weights. Let d be distance, R radius, h fulfilment hours, p EUR unit price and u urgency (0.2 normal, 0.6 urgent, 1 critical).

| Contribution | Points |
| --- | --- |
| Catalogue identity or documented alternative | 25 or 20 |
| Enough database stock | 10 |
| Proximity | 20 × (1 − d/R) |
| Fulfilment within deadline before transit | 15, otherwise 0 |
| Speed | 10 / (1 + h/24) |
| Recent supplier confirmation | 10, otherwise 0 |
| EUR price | 10 / (1 + p/100), other currencies receive 0 |
| Urgency | 10 × u / (1 + h/8) |

Descending totals tie-break by listing UUID. Synthetic stock never earns confirmation points. Stale and unconfirmed counts remain visible for enquiries. The estimator multiplies each sourcing time by the entered hourly cost. Estimated net benefit equals the time difference times that rate less incremental sourcing cost. Negative estimates are possible.

### Semantic retrieval

A browser Web Worker runs Transformers.js with the [Xenova ONNX export](https://huggingface.co/Xenova/all-MiniLM-L6-v2/tree/751bff37182d3f1213fa05d7196b954e230abad9) of [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2). Both Transformers.js and the model are Apache-2.0 licensed. A quantized CPU model, single-threaded WASM, mean pooling and normalization produce 384-dimensional vectors. No GPU, paid API, model server or pgvector is required.

The server still handles normal GET searches. A submitted text query also triggers on-device retrieval over catalogue descriptions. Queries are present in application URLs and server requests, so avoid confidential input. No query goes to a third-party embedding API. The worker computes cosine similarity for up to 500 parts in batches of eight and displays the five nearest catalogue entries. Model ID, dimension, output count, indices and finite nonzero vectors are validated. No score is a compatibility probability. Incompatible entries can have high text similarity.

The server independently assesses every catalogue row. Each suggestion displays its server classification and links to an ordinary search by code, retaining the report and radius. Neither similarity values nor cached embeddings are passed to mutation RPCs. Eligibility, ranking and request permissions remain server and database decisions.

A worker-local map caches up to 500 catalogue vectors. When Cache Storage is available, the latest catalogue vector matrix is also cached by model revision, pooling and a SHA-256 digest of ordered catalogue content. This cache is shared within the browser origin. Clearing site data removes it. Queries and raw descriptions are never written to this vector cache. If the model fails, assets are unavailable, storage is blocked or inference takes over 45 seconds, deterministic search remains available. Failed persistent caching alone does not stop inference.

### Demo registration

The server sends the validated name as display_name in Supabase user metadata. It only prefills the editable onboarding name. The SSR client persists the session issued by signUp. Protected routes validate the user before loading membership. The initial dashboard follows organization kind and does not change permissions. Only trusted app metadata controls administrator access.

## Phase 4 transaction boundary

The inventory and recovery server components fetch operations and an authenticated orders projection on each request. The existing availability RPC creates the enquiry. A trigger records that event even for direct API callers. The order forms use Zod and a Next server action with the session-bound client. The view field controls the return route only. Both routes are revalidated. Refresh the other account to see changes. No message broker or external notification provider is required.

PostgreSQL owns identity, permissions, transitions, clock, arithmetic and locks. One orders RPC commits the business change, audit rows, timeline and inbox writes together. The UI derives the breakdown timeline from the report and authorized request events. Legacy enquiries use their original creation timestamps. The supplier sees request history, description and required part but receives no machine name, report identifier, hourly rate or estimated savings. Notifications are per recipient and active organization, with deep links to the correct workspace. The initiating user is excluded from their own alerts. Expiration is system attributed.

The MiniLM worker and deterministic ranking remain independent of transactions. Neither client scores nor calculated totals authorize an order. See [database invariants](DATABASE.md#phase-4-transactions). The initial projection returns complete histories. Paginate before high-volume use.

## Phase 5A · Interface

The authenticated server page uses the existing membership and operational projections. Query parameters select one task at a time. User-provided identifiers are resolved inside the returned tenant scope. The server decides which request details to render. Client components handle filters, native dialogs, camera and file input, maps and guided entry. Mutations return to the corresponding inventory, report, notification or transaction. Existing server validation and PostgreSQL permissions remain authoritative. The client never calculates compatibility approvals or changes inventory counters.

The pre-report catalogue query uses an authorized part to identify the existing catalogue partition. It ignores that reference item's mapping evidence and grants no technical tier or request button. In report mode the original source, specification assessment and ranking functions apply. Semantic evidence is separate. Tesseract loads local assets on demand. Component timestamps hydrate from a UTC fallback to device-local time. See [the operator guide](WORKSPACES.md).
