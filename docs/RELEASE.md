# SpareGrid AI · Phase 5B release runbook

This is a local release candidate. No push, deployment or hosted setting change has been made. Rehearse with an isolated staging project. Never reseed, reset or run a test transaction against real inventory.

## Judge access

Share the approved HTTPS origin followed by `/demo/factory`. Search for `6205-2RS`, compare two synthetic leads, then select **Switch to supplier** or open `/demo/supplier`. These pages read fixture data. They require no login, administrator key, shared password or changes to email confirmation. They demonstrate discovery and demand. For the full transaction use the [local browser tests](../tests/marketplace.flow.ts) or separate nonprivileged accounts in staging. A search match or catalogue review never certifies engineering suitability.

## GitHub handoff

The current branch is main. The working tree includes previously untracked application files and migrations. A tracked-files-only commit would omit required code. Before pushing check the destination and Git integrations. A push to a connected Vercel repository can create a preview or production deployment. Hold the push until authorized if automatic builds are enabled.

From the repository root, after reviewing all candidate files, run

```bash
git status --short --untracked-files=all
git remote -v
git switch -c release/phase-5b
git add -A -- .
git diff --cached --stat
git diff --cached --check
git diff --cached --name-only
git diff --cached
```

Confirm origin is `https://github.com/abhishekjadhao31/sparegrid-ai.git` or its SSH equivalent. Review locally without pasting private values. Only the blank .env.example belongs in Git. Stop if private environment files, tokens, database URIs, Vercel project settings, TLS keys, local assets or test sessions appear. Keep all twelve migration files. When approved, run

```bash
git commit -m "Prepare SpareGrid AI marketplace for Vercel release"
git push -u origin release/phase-5b
```

Open a pull request into main, check Verify and review the diff. Merge only when release is approved. Never force push.

## Vercel project

Use the Next.js framework preset with root `./`, production branch `main`, Node.js `24.x` to match CI, standard build machine, default framework output directory and default development settings. Leave the output override off. [vercel.json](../vercel.json) specifies the install and build commands.

| Setting | Value |
| --- | --- |
| Install Command | `ONNXRUNTIME_NODE_INSTALL=skip npm ci` |
| Build Command | `npm run build` |
| Local production server | `npm run start` |
| Required public URL | `NEXT_PUBLIC_SUPABASE_URL=https://PROJECT_REF.supabase.co` |
| Required public key | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from the same project's Connect dialog, beginning with `sb_publishable_` |
| Optional server setting | `STOCK_FRESH_HOURS=24` for display freshness. Database reservation rules remain independent. |

Use Project Settings → Environment Variables. Set the two public values for Production before building. For Preview use an isolated Supabase project or leave both unset for public demo only. Do not copy production secrets into previews. The browser bundle embeds public variables at build time, so rebuild after changes. Never provide a service role, database connection string, private API key, admin token or model token. Keep dev dependencies available to the build. No post-deploy server process, static export, output rewrite, paid inference service or schema migration hook is needed.

## Supabase production

1. Choose the canonical host first. For example, if the assigned origin is `https://sparegrid-ai.vercel.app`, use that exact value as **Authentication → URL Configuration → Site URL**. Replace the example everywhere with your actual HTTPS origin. Set **Redirect URLs** to the exact `https://sparegrid-ai.vercel.app/` and `https://sparegrid-ai.vercel.app/login` URLs. Do not allow arbitrary preview subdomains. Configure staging separately. See [Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls).
2. In Authentication → Sign In / Providers enable Email, allow signups for public registration and keep Confirm email enabled. In Emails → Templates → Confirm signup, use the standard link `<a href="{{ .ConfirmationURL }}">Confirm email</a>`. Registration supplies no custom redirect. Supabase verifies the address and returns to the Site URL. Users then choose Sign in and enter their password. The app does not exchange an OAuth code or implement /auth/callback. Verify confirmation delivery before admitting external users. Supabase's [built-in mail sender](https://supabase.com/docs/guides/auth/auth-smtp) restricts delivery to project team addresses. Use an approved SMTP setup for external signups. Never weaken confirmation to bypass a mail limit.
3. Confirm the target has the [migration sequence](DEPLOYMENT.md#phase-3-setup) through 0012. No schema change is required for Phase 5B. Do not rerun installed migrations. Keep RLS enabled, private schema unexposed and grants unchanged. Confirm any previous demo accounts have verified ownership before granting real access.
4. Check Database → Publications → supabase_realtime for public.workspace_updates. This read-only query should return one row. If missing, review the target and obtain approval before correcting the publication.

```sql
select pubname, schemaname, tablename
from pg_publication_tables
where pubname = 'supabase_realtime'
  and schemaname = 'public' and tablename = 'workspace_updates';
```

Only the workspace ID and timestamps are needed for invalidation. The authenticated client filters by the active organization ID. The membership policy authorizes reads. Inventory, submission and notification triggers update that organization's marker. Visible idle pages refresh after a 500 ms debounce with a 90 second polling fallback. Hidden pages, open dialogs and focused forms suppress automatic refresh. Check the next idle poll or reload after editing. Follow [Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes). Do not publish private business tables to make refresh work.

## Model and OCR delivery

The install flag skips optional onnxruntime-node native binary downloads. Transformers.js may still install the transitive npm package. No native inference library is loaded by server functions. The build uses npm registry packages and prebuild copies browser assets into public. Four public files from Xenova/all-MiniLM-L6-v2 at revision `751bff37182d3f1213fa05d7196b954e230abad9` require HTTPS access to huggingface.co and its file delivery redirects. Each download gets up to three 120-second attempts and SHA-256 verification. Generated directories are ignored by Git. Check logs for “Verified MiniLM model and staged browser runtime”. CI uses `npm run model:prepare` as a strict check. The ordinary build can continue with lexical search after a failed download. Investigate that warning before promising semantic search.

| Static file group | Approximate raw size |
| --- | ---: |
| Quantized ONNX | 22.97 MB |
| ONNX Web WASM | 26.86 MB |
| Transformers.js, WASM loader and model metadata | 1.35 MB |
| English OCR worker, embedded WASM core and language data | 6.96 MB |

The two directories total about 58.1 MB before transfer compression. Keep them static and same-origin. The browser worker uses one WASM thread, no external model requests and content-keyed embeddings. OCR runs on the user's device. A restrictive CSP must permit same-origin module workers, Tesseract's blob worker, WASM compilation and the intended Supabase HTTPS and WSS endpoints. Do not serve HTML fallbacks for assets. Check network egress and mobile browser memory under actual load.

The local candidate source was about 10.7 MB. [Vercel limits](https://vercel.com/docs/limits) include a 45-minute build and a 100 MB Hobby CLI source upload limit. The [standard build machine](https://vercel.com/docs/builds/managing-builds) has 8 GB memory. Browser assets are separate from the [250 MB function package limit](https://vercel.com/docs/functions/limitations). Inspect the actual Vercel build diagnostics and function traces after approval. Local measurements do not guarantee hosted resource usage. Confirm the plan is appropriate for the intended use.

## Post-deployment checks

- [ ] Check canonical HTTPS, favicon, page titles, landing navigation, missing URL and both sample routes in a signed-out browser. Test 375, 768 and 1440 pixel widths. Confirm no genuine records in the sample.
- [ ] Verify unregistered access to /factory, /supplier, /admin and /onboarding redirects to login. Confirm a new authorized test email, sign in, reload, renew the session, sign out and retry protected routes. Check secure, host-scoped SameSite=Lax session cookies and private, no-store responses. Browser Supabase session cookies are intentionally readable by its client SDK.
- [ ] In staging, use independent supplier, factory and unrelated accounts. Publish a synthetic part through the website and verify automatic linkage, conflict routing, nearby search and technical checks. Check the signed-in workspace channel over WSS. Trigger a notification, confirm prompt refresh in the intended account before the poll, and confirm no third-account data or event. Test with an active form.
- [ ] On a cold browser verify /minilm/ modules return JavaScript and WASM returns application/wasm. Inspect the ONNX download and 384-dimensional results. Repeat for cache reuse. Block /minilm/ in a fresh profile and verify exact, fuzzy and specification search. Scan a non-sensitive label and verify /ocr/ resources and editable extracted text.
- [ ] In staging complete quote, suitability confirmation, reservation, dispatch, receipt and recovery. Check notification links, quantity changes, prices, ETA and timestamps. Confirm an incompatible substitution cannot reserve stock.
- [ ] Review server logs without copying credentials. If a release fails, revert to the prior known-good deployment and recheck Auth and asset settings. Preserve database records and migration history.
