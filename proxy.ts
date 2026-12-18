import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { settings } from "@/lib/settings";
import type { Database } from "@/lib/database.types";
export async function proxy(request: NextRequest) {
  const env = settings();
  if (!env) return NextResponse.next();
  let response = NextResponse.next({ request });
  const client = createServerClient<Database>(env.url, env.key, {
    cookieOptions: {
      secure:
        process.env.VERCEL === "1" ||
        request.nextUrl.protocol === "https:" ||
        request.headers.get("x-forwarded-proto") === "https",
    },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(changes, headers) {
        for (const { name, value } of changes) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of changes)
          response.cookies.set(name, value, options);
        for (const [key, value] of Object.entries(headers))
          response.headers.set(key, value);
      },
    },
  });
  await client.auth.getUser();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export const config = {
  matcher: [
    "/factory/:path*",
    "/supplier/:path*",
    "/admin/:path*",
    "/onboarding/:path*",
  ],
};
