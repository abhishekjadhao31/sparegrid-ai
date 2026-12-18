import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Database } from "./database.types";
import { settings } from "./settings";

export async function serverClient(writable = false) {
  const config = settings();
  if (!config) redirect("/login?message=configuration");
  const jar = await cookies();
  return createServerClient<Database>(config.url, config.key, {
    cookieOptions: {
      secure:
        process.env.VERCEL === "1" ||
        (await headers()).get("x-forwarded-proto") === "https",
    },
    cookies: {
      getAll: () => jar.getAll(),
      setAll(changes) {
        // Proxy persists refreshes for read-only server components.
        if (writable)
          for (const { name, value, options } of changes)
            jar.set(name, value, options);
      },
    },
  });
}
export async function requireUser(writable = false) {
  const client = await serverClient(writable);
  const {
    data: { user },
    error,
  } = await client.auth.getUser();
  if (error || !user || user.is_anonymous) redirect("/login");
  return { client, user };
}
export async function membership() {
  const { client, user } = await requireUser();
  const { data, error } = await client
    .from("memberships")
    .select("role,organizations(id,name,kind,is_demo)")
    .eq("user_id", user.id)
    .order("created_at")
    .order("id")
    .limit(1)
    .maybeSingle();
  if (error) throw new Error("Unable to check organization membership");
  return { client, user, role: data?.role, org: data?.organizations };
}
