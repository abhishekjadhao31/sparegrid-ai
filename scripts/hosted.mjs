// Only GET. No raw error bodies, credentials, identifiers or user rows are logged.
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import assert from "node:assert/strict";
const env = parseEnv(readFileSync(".env.local", "utf8"));
const base = env.NEXT_PUBLIC_SUPABASE_URL,
  key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
assert(
  /^https:\/\/[a-z0-9]{20}\.supabase\.co\/?$/.test(base) &&
    key.startsWith("sb_publishable_"),
);
const types = readFileSync("lib/database.types.ts", "utf8");
const schema = [
  ...types.matchAll(/^      (\w+): \{\n        Row: \{([^}]+)\}/gm),
].map(([, name, fields]) => [
  name,
  [...fields.matchAll(/(\w+):/g)].map((m) => m[1]).join(","),
]);
assert.equal(schema.length, 20);
const rpc = (name, payload = { action: "read" }) =>
  "rpc/" + name + "?payload=" + encodeURIComponent(JSON.stringify(payload));
async function get(path, token) {
  const r = await fetch(new URL("/rest/v1/" + path, base), {
    headers: {
      apikey: key,
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
  const data = await r.json().catch(() => null);
  return { status: r.status, data };
}
async function run() {
  const paths = [
    ...schema.map(([name, cols]) => name + "?select=" + cols + "&limit=0"),
    "rpc/onboard?person=&company=&category=",
    ...[
      "operations",
      "market",
      "availability",
      "catalogue",
      "import_stock",
      "orders",
      "products",
    ].map((n) => rpc(n, n === "import_stock" ? [] : undefined)),
  ];
  for (let i = 0; i < paths.length; i += 4)
    await Promise.all(
      paths.slice(i, i + 4).map(async (path) => {
        const name = path.split("?")[0];
        const { data, status } = await get(path);
        const code = /^(42501|42P01|42703|PGRST\d+)$/.test(data?.code)
          ? data.code
          : "other";
        const denied =
          status === 401 &&
          code === "42501" &&
          data.message ===
            "permission denied for " +
              (name.includes("/")
                ? "function " + name.slice(4)
                : "table " + name);
        console.log(
          name,
          status,
          code,
          denied ? "anonymous denial confirmed" : "investigate",
        );
        if (!denied) process.exitCode = 1;
      }),
    );
  const tokens = [env.SG_TEST_TOKEN_A, env.SG_TEST_TOKEN_B];
  if (!tokens.every(Boolean)) {
    console.log("Authenticated checks skipped. Two test tokens required.");
    return;
  }
  const orgs = [];
  for (const [i, token] of tokens.entries()) {
    const auth = await fetch(new URL("/auth/v1/user", base), {
      headers: { apikey: key, Authorization: "Bearer " + token },
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    assert(auth.ok);
    const user = await auth.json();
    assert(user.id && !user.is_anonymous);
    for (const [name, cols] of schema)
      assert(
        (await get(name + "?select=" + cols + "&limit=0", token)).status ===
          (["quotations", "request_events"].includes(name) ? 403 : 200),
      );
    const read = async (path) => {
      const r = await get(path, token);
      if (r.status !== 200)
        console.error(
          path.split("?")[0],
          r.status,
          /^(42501|P0001|PGRST\d+)$/.test(r.data?.code)
            ? r.data.code
            : "request failed",
        );
      assert(r.status === 200);
      return r.data;
    };
    const members = await read(
      "memberships?select=user_id,organization_id,organizations(is_demo)&order=created_at,id",
    );
    assert(members.length === 1 && members[0].user_id === user.id);
    const org = members[0].organization_id;
    orgs.push(org);
    const data = await read(rpc("operations"));
    for (const group of ["stock", "reports", "sites"])
      assert((data[group] ?? []).every((row) => row.organization_id === org));
    const sites = await read("locations?select=id&organization_id=eq." + org);
    assert(
      sites.length === (data.sites ?? []).length &&
        sites.every((s) => data.sites.some((l) => l.id === s.id)),
    );
    assert(members[0].organizations.is_demo === data.demo);
    const lab = data.parts?.find((part) => part.code === "LAB-B25");
    console.log("Account", i + 1, {
      demo: data.demo,
      parts: data.parts?.length ?? 0,
      labB25: Boolean(lab),
      savedLocations: sites.length,
      usableLocations: (data.sites ?? []).filter(
        (s) => s.latitude != null && s.longitude != null,
      ).length,
    });
    await read(rpc("products"));
    await read(rpc("market"));
    await read(rpc("availability"));
    await read(rpc("orders"));
    if (!data.parts?.length) {
      console.warn(
        "Empty catalogue for this organization mode. Search skipped.",
      );
      continue;
    }
    const source = lab ?? data.parts[0];
    assert(
      (
        await read(rpc("catalogue", { source: source.id, q: source.code }))
      ).some((h) => h.id === source.id),
    );
  }
  assert(orgs[0] !== orgs[1]);
  for (const [i, token] of tokens.entries())
    for (const table of [
      "product_submissions",
      "sourcing_needs",
      "inventory",
      "breakdowns",
      "part_requests",
      "memberships",
      "locations",
      "audit_logs",
    ]) {
      const result = await get(
        table + "?select=id&organization_id=eq." + orgs[1 - i] + "&limit=1",
        token,
      );
      assert(result.status === 200 && result.data?.length === 0);
    }
  if (!process.exitCode)
    console.log(
      "Authenticated schema, read RPCs and cross-organization filters passed",
    );
}
run().catch(() => {
  console.error(
    "Verification incomplete. Check connectivity, test credentials, catalogue access and membership scope.",
  );
  process.exitCode = 1;
});
