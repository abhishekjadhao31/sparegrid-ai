// Read runtime server settings on each request, including in preview deployments.
export function settings() {
  const {
    NEXT_PUBLIC_SUPABASE_URL: url,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key,
  } = process.env;
  return url && key ? { url, key } : null;
}
