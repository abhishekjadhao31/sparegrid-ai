import { PublicNav } from "@/components/public";
import { AuthSubmit } from "./auth-submit";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { login, logout, register } from "@/app/actions";
const messages = new Map([
  [
    "configuration",
    "Authentication is unavailable. Contact your workspace administrator.",
  ],
  ["invalid", "Check the form fields and try again."],
  ["failed", "Sign-in failed. Check your email and password."],
  ["duplicate", "This email is already registered. Sign in instead."],
  [
    "limited",
    "Sign-in and registration requests are temporarily limited. Wait before retrying.",
  ],
  [
    "email_limit",
    "The email sending limit has been reached. If you already received a link, use it. Otherwise try again later.",
  ],
  ["weak", "Choose a stronger password with at least 12 characters."],
  [
    "no_session",
    "Automatic sign-in was unavailable. Sign in once your account is active.",
  ],
  ["unverified", "This account requires email verification before sign-in."],
  ["signup", "Registration failed. Check your password or try again later."],
  ["setup", "Could not create the organization. Please retry."],
  ["denied", "Administrator access required."],
]);
export type Query = { searchParams: Promise<{ message?: string }> };
export function Notice({ message }: { message?: string }) {
  const text = messages.get(message ?? "");
  return text ? (
    <p role="status" className="rounded-lg bg-amber-100 p-3">
      {text}
    </p>
  ) : null;
}
export function SignOut() {
  return (
    <form action={logout}>
      <Button variant="outline">Sign out</Button>
    </form>
  );
}
export function Account({
  signup = false,
  message,
}: {
  signup?: boolean;
  message?: string;
}) {
  return (
    <>
      <PublicNav />
      <main className="mx-auto max-w-md px-4 py-14">
        <section className="panel">
          <p className="label text-teal-800">SpareGrid AI · Workspace</p>
          <h1 className="text-3xl font-bold my-5">
            {signup ? "Create account" : "Sign in"}
          </h1>
          <form action={signup ? register : login} className="account">
            <Notice message={message} />
            {signup && (
              <label>
                Your name
                <input
                  required
                  name="name"
                  autoComplete="name"
                  maxLength={100}
                />
              </label>
            )}
            <label>
              Email
              <input
                required
                autoComplete="email"
                name="email"
                type="email"
                maxLength={254}
              />
            </label>
            <label>
              Password {signup && "(12+ characters)"}
              <input
                required
                type="password"
                name="password"
                minLength={signup ? 12 : 1}
                maxLength={256}
                autoComplete={signup ? "new-password" : "current-password"}
              />
            </label>
            <AuthSubmit signup={signup} />
            {(message === "limited" || message === "email_limit") && (
              <Link className="underline" href="/demo/factory">
                Explore sample records without signing in
              </Link>
            )}
            <Link className="underline" href={signup ? "/login" : "/register"}>
              {signup ? "Already registered? Sign in" : "Create an account"}
            </Link>
          </form>
        </section>
      </main>
    </>
  );
}
