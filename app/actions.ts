"use server";
import { redirect } from "next/navigation";
import { credentials, organization, registration, dashboard } from "@/lib/auth";
import { membership, requireUser, serverClient } from "@/lib/server";

export async function register(form: FormData) {
  const parsed = registration.safeParse(Object.fromEntries(form));
  if (!parsed.success) redirect("/register?message=invalid");
  const client = await serverClient(true);
  const { name, email, password } = parsed.data;
  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: { data: { display_name: name } },
  });
  if (error?.code === "user_already_exists" || error?.code === "email_exists")
    redirect("/register?message=duplicate");
  if (error?.code === "weak_password") redirect("/register?message=weak");
  if (error?.code === "over_email_send_rate_limit")
    redirect("/register?message=email_limit");
  if (error?.code === "over_request_rate_limit" || error?.status === 429)
    redirect("/register?message=limited");
  if (error) redirect("/register?message=signup");
  if (!data.session) redirect("/login?message=no_session");
  redirect("/onboarding");
}
export async function login(form: FormData) {
  const parsed = credentials.safeParse(Object.fromEntries(form));
  if (!parsed.success) redirect("/login?message=failed");
  const client = await serverClient(true);
  const { error } = await client.auth.signInWithPassword(parsed.data);
  if (error?.code === "email_not_confirmed")
    redirect("/login?message=unverified");
  if (error?.status === 429) redirect("/login?message=limited");
  if (error) redirect("/login?message=failed");
  const { org } = await membership();
  redirect(org ? dashboard(org.kind) : "/onboarding");
}
export async function onboard(form: FormData) {
  const { client } = await requireUser(true);
  const parsed = organization.safeParse(Object.fromEntries(form));
  if (!parsed.success) redirect("/onboarding?message=invalid");
  const { error } = await client.rpc("onboard", parsed.data);
  if (error) redirect("/onboarding?message=setup");
  redirect(dashboard(parsed.data.category));
}
export async function logout() {
  const client = await serverClient(true);
  const { error } = await client.auth.signOut({ scope: "local" });
  if (error) throw new Error("Sign out failed. Please retry.");
  redirect("/login");
}
