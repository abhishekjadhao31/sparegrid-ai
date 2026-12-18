import { Brand } from "@/components/common";
import { dashboard } from "@/lib/auth";
import { membership } from "@/lib/server";
import { redirect } from "next/navigation";
import { Notice, SignOut, type Query } from "@/components/account";
import { Button } from "@/components/ui/button";
import { onboard } from "@/app/actions";
export const metadata = {
  title: "Set up your organization",
  robots: { index: false, follow: false },
};
export default async function Page({ searchParams }: Query) {
  const { org, user } = await membership();
  if (org) redirect(dashboard(org.kind));
  return (
    <>
      <div className="bg-navy py-5">
        <div className="wrap">
          <Brand />
        </div>
      </div>
      <main className="mx-auto max-w-lg py-12 px-4">
        <section className="panel">
          <h1 className="text-3xl font-bold">Set up your organization</h1>
          <p className="my-5">
            Every organization can request and supply parts.
          </p>
          <form action={onboard} className="account mb-4">
            <Notice message={(await searchParams).message} />
            <label>
              Your name
              <input
                defaultValue={
                  typeof user.user_metadata?.display_name === "string"
                    ? user.user_metadata.display_name
                    : ""
                }
                name="person"
                autoComplete="name"
                required
                maxLength={100}
              />
            </label>
            <label>
              Organization name
              <input
                name="company"
                autoComplete="organization"
                required
                maxLength={120}
              />
            </label>
            <label>
              Organization type
              <select name="category">
                <option value="factory">Factory</option>
                <option value="dealer">Dealer</option>
                <option value="workshop">Repair workshop</option>
              </select>
            </label>
            <Button>Create organization</Button>
          </form>
          <SignOut />
        </section>
      </main>
    </>
  );
}
