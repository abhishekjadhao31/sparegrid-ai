import { Brand } from "./common";
import Link from "next/link";
import { settings } from "@/lib/settings";
import { serverClient } from "@/lib/server";
import { cache } from "react";
export const signedIn = cache(async () => {
  if (!settings()) return false;
  const {
    data: { user },
  } = await (await serverClient()).auth.getUser();
  return !!user && !user.is_anonymous;
});
export async function PublicNav() {
  const signed = await signedIn();
  return (
    <header className="bg-navy text-white">
      <div className="wrap between py-5 max-w-[1270px]!">
        <Brand />
        <nav className="flex items-center gap-4 md:gap-8 font-semibold">
          <Link className="hidden sm:block" href="/#solutions">
            Solutions
          </Link>
          <Link className="hidden sm:block" href="/#workflow">
            How it works
          </Link>
          {signed ? (
            <Link className="btn primary" href="/factory">
              Workspace
            </Link>
          ) : (
            <>
              <Link href="/login">Sign in</Link>
              <Link
                className="btn bg-teal-300! text-navy! border-none! max-sm:px-2!"
                href="/register"
              >
                Get started
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
