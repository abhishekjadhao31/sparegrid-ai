import type { Database } from "./database.types";
import { createBrowserClient } from "@supabase/ssr";
import { z } from "zod";
export function browserClient() {
  return createBrowserClient<Database>(
    z.url().parse(process.env.NEXT_PUBLIC_SUPABASE_URL),
    z.string().min(1).parse(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
    {
      cookieOptions: {
        secure:
          typeof window !== "undefined" &&
          window.location.protocol === "https:",
      },
    },
  );
}
export async function currentUser() {
  const { data, error } = await browserClient().auth.getUser();
  if (error) throw error;
  return data.user;
}
