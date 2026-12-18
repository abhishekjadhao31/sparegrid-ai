import nextEnv from "@next/env";
import { parseEnv } from "node:util";
import { readFileSync } from "node:fs";

async function verify() {
  const dev = process.argv.includes("--dev");
  nextEnv.loadEnvConfig(process.cwd(), dev, {
    info() {},
    error() {
      throw Error();
    },
  });
  const {
    NEXT_PUBLIC_SUPABASE_URL: url,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key,
  } = process.env;
  if (
    !/^https:\/\/[a-z0-9]{20}\.supabase\.co\/?$/.test(url ?? "") ||
    !/^sb_publishable_[\w-]+$/.test(key ?? "")
  ) {
    console.error("Expected a hosted Supabase URL and publishable key.");
    return false;
  }
  const local = parseEnv(readFileSync(".env.local", "utf8"));
  if (
    local.NEXT_PUBLIC_SUPABASE_URL !== url ||
    local.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY !== key
  ) {
    console.error(
      "Effective Next.js settings differ from .env.local. Check environment overrides.",
    );
    return false;
  }
  console.log(dev ? "Development" : "Production", "settings match .env.local.");
  // A publishable key identifies the project client. No user JWT is available here.
  const get = (path) =>
    fetch(new URL(path, url), {
      headers: { apikey: key },
      redirect: "error",
      signal: AbortSignal.timeout(12000),
      cache: "no-store",
    });
  const auth = await get("/auth/v1/settings");
  const ref = auth.headers.get("sb-project-ref");
  const settings = await auth.json().catch(() => null);
  if (
    auth.status !== 200 ||
    !settings?.external ||
    (ref && ref !== new URL(url).hostname.split(".")[0])
  ) {
    console.error("Auth project/key check failed. HTTP", auth.status);
    return false;
  }
  console.log(
    "Auth settings HTTP 200. Publishable key accepted.",
    ref ? "Project reference matches." : "Project header absent.",
  );
  if (typeof settings.mailer_autoconfirm === "boolean") {
    console.log(
      settings.mailer_autoconfirm
        ? "Confirm email is OFF. Direct email signup is configured."
        : "Confirm email is ON. New email signups require confirmation.",
    );
  }
  // HEAD omits the diagnostic body. GET with limit=0 keeps all table rows private.
  const rest = await get("/rest/v1/parts?select=id&limit=0");
  const result = await rest.json().catch(() => null);
  if (
    rest.status === 401 &&
    result?.code === "42501" &&
    result.message === "permission denied for table parts"
  ) {
    console.log(
      "Data API HTTP 401, PostgreSQL 42501. Expected anonymous SELECT denial on parts.",
    );
    return true;
  }
  console.error(
    "Unexpected anonymous parts response. HTTP",
    rest.status,
    "Check access policy and API configuration.",
  );
  return false;
}
try {
  if (!(await verify())) process.exitCode = 1;
} catch {
  console.error(
    "Unable to verify connectivity. Check .env.local, network and response format.",
  );
  process.exitCode = 1;
}
