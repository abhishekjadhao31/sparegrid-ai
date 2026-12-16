import { createBrowserClient } from "@supabase/ssr";
import { z } from "zod";
export function browserClient() {
  return createBrowserClient(
    z.url().parse(process.env.NEXT_PUBLIC_SUPABASE_URL),
    z.string().min(1).parse(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
  );
}
export async function currentUser() {
  const { data, error } = await browserClient().auth.getUser();
  if (error) throw error;
  return data.user;
}
