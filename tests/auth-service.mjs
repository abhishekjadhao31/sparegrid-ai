// Loopback contract double. No remote requests or persistent accounts.
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { migrate } from "../scripts/local-db.mjs";
import { readFileSync } from "node:fs";
const db = new PGlite({ extensions: { pg_trgm } });
await migrate(db);
await db.exec(readFileSync("supabase/evaluation.sql", "utf8"));
const users = new Map();
const tokens = new Map();
users.set("admin@example.test", {
  user: {
    id: randomUUID(),
    email: "admin@example.test",
    app_metadata: { sparegrid_admin: true },
    user_metadata: {},
  },
  org: { name: "Test", kind: "dealer", is_demo: false },
});
const adminId = users.get("admin@example.test").user.id;
await db.query("insert into auth.users values($1)", [adminId]);
await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
  adminId,
]);
await db.query("select onboard('Administrator','Test','dealer')");
createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  let body = "";
  for await (const chunk of req) body += chunk;
  const data = JSON.parse(body || "{}");
  const reply = (value, status = 200) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(value));
  };
  if (path === "/") return reply({});
  // Explicit fixture action in this loopback test server only, never part of signup.
  if (path === "/fixtures/enroll" && req.method === "POST") {
    const fixture = users.get(data.email);
    if (!fixture?.orgId) return reply({}, 404);
    await db.query("select private.enable_demo_catalogue($1)", [fixture.orgId]);
    fixture.org.is_demo = true;
    return reply({});
  }
  if (path === "/auth/v1/signup") {
    if (
      data.email === "limited@example.test" ||
      data.email === "quota@example.test"
    ) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      return reply(
        {
          code: 429,
          error_code:
            data.email === "quota@example.test"
              ? "over_email_send_rate_limit"
              : "over_request_rate_limit",
          message: "Rate limited",
        },
        429,
      );
    }
    if (users.has(data.email))
      return reply(
        {
          code: 422,
          error_code: "user_already_exists",
          message: "User already registered",
        },
        422,
      );
    const user = {
      id: randomUUID(),
      email: data.email,
      app_metadata: {},
      user_metadata: { ...data.data, sparegrid_admin: true },
    };
    await db.query("insert into auth.users values($1)", [user.id]);
    users.set(data.email, { user });
    if (data.email.startsWith("no-session-")) return reply(user);
  }
  if (path === "/auth/v1/token" || path === "/auth/v1/signup") {
    const account = users.get(data.email);
    if (!account || data.password !== "demo-only-password")
      return reply({ message: "Invalid credentials" }, 400);
    const access_token = randomUUID();
    tokens.set(access_token, account);
    return reply({
      access_token,
      refresh_token: randomUUID(),
      expires_in: 3600,
      token_type: "bearer",
      user: account.user,
    });
  }
  const token = req.headers.authorization?.slice(7);
  const account = tokens.get(token);
  if (!account) return reply({ message: "unauthorized" }, 401);
  if (path === "/auth/v1/user") return reply(account.user);
  if (path === "/auth/v1/logout") {
    tokens.delete(token);
    return reply({}, 204);
  }
  const fn = path.split("/").at(-1);
  if (
    [
      "onboard",
      "operations",
      "catalogue",
      "market",
      "availability",
      "import_stock",
      "orders",
      "products",
    ].includes(fn)
  ) {
    try {
      const value = await db.transaction(async (tx) => {
        await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [
          account.user.id,
        ]);
        await tx.query("select set_config('request.jwt.claims',$1,true)", [
          JSON.stringify({ app_metadata: account.user.app_metadata }),
        ]);
        await tx.exec("set local role authenticated");
        if (fn === "onboard") {
          const id = (
            await tx.query("select onboard($1,$2,$3) as id", [
              data.person,
              data.company,
              data.category,
            ])
          ).rows[0].id;
          account.orgId = id;
          account.org = {
            id,
            name: data.company,
            kind: data.category,
            is_demo: false,
          };
          return id;
        }
        return (
          await tx.query("select " + fn + "($1::jsonb) as result", [
            JSON.stringify(data.payload),
          ])
        ).rows[0].result;
      });
      return reply(value);
    } catch (e) {
      console.error(e.message);
      return reply({ message: "DB rejected operation" }, 400);
    }
  }
  if (path === "/rest/v1/memberships") {
    return reply(
      account.org ? [{ role: "owner", organizations: account.org }] : [],
    );
  }
  return reply({}, 404);
}).listen(3101, "127.0.0.1");
