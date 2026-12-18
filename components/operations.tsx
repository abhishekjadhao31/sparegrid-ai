import { settings } from "@/lib/settings";
import { Live } from "./live";
import { ProductAction, Submissions } from "./products";
import type { Submission } from "@/lib/products";
import Link from "next/link";
import { redirect } from "next/navigation";
import { membership } from "@/lib/server";
import { isAdmin } from "@/lib/auth";
import { url, partLabel, presentBook, unit } from "@/lib/presentation";
import type { Data } from "@/lib/operations";
import type { Book } from "@/lib/orders";
import { Shell } from "./shell";
import { Inbox, Orders, ReportTimeline } from "./orders";
import { tableData } from "@/lib/presentation";
import { Inventory, ReportTable, Wizard } from "./records";
import { Overview, Metrics } from "./overview";
import { Locations } from "./locations";
import { Results } from "./results";
import { Notice, SignOut } from "./account";
import { DateText } from "./common";
export type Props = {
  searchParams: Promise<Record<string, string | undefined>>;
};
export async function Operations({
  supplier = false,
  overview = false,
  searchParams,
}: Props & { supplier?: boolean; overview?: boolean }) {
  const { org, client, user, role } = await membership();
  if (!org) redirect("/onboarding");
  const p = await searchParams;
  const tab = overview
    ? "overview"
    : p.report
      ? "search"
      : p.tab || (supplier ? "stock" : "breakdowns");
  const [result, requests, submissions, needs, profile] = await Promise.all([
    client.rpc("operations", { payload: { action: "read" } }),
    client.rpc("orders", { payload: { action: "read" } }),
    supplier && tab === "stock" && !org.is_demo
      ? client.rpc("products", { payload: { action: "read" } })
      : null,
    !supplier && tab === "search" && !org.is_demo
      ? client.rpc("products", { payload: { action: "needs" } })
      : null,
    supplier && !org.is_demo && ["overview", "stock", "settings"].includes(tab)
      ? client.rpc("products", { payload: { action: "profile" } })
      : null,
  ]);
  const data = result.data as unknown as Data | null,
    rawBook = requests.data as unknown as Book | null;
  if (
    result.error ||
    !data ||
    data.demo !== org.is_demo ||
    data.parts?.some(
      (part) => !part?.id || !part.code || part.is_demo !== data.demo,
    ) ||
    requests.error ||
    !rawBook
  )
    return (
      <main className="wrap py-12">
        <p role="alert" className="note">
          Workspace unavailable. Check your organization access or ask an
          administrator to check catalogue and order permissions.
        </p>
        <SignOut />
      </main>
    );
  const book = presentBook(rawBook, data.parts ?? []);
  const orders = book.orders.filter((o) => o.incoming === supplier);
  const reports = data.reports ?? [];
  const r = reports.find((b) => b.id === (p.report || p.id));
  const heading =
    tab === "stock"
      ? "Inventory management"
      : tab === "new"
        ? "Report breakdown"
        : tab === "search"
          ? "Find spare parts"
          : "Breakdowns";
  const empty = !data.parts?.length;
  const business = role === "owner" && (
    <details>
      <summary>Business information</summary>
      <ProductAction>
        <label>
          Capabilities and service area
          <textarea
            required
            maxLength={500}
            name="note"
            defaultValue={typeof profile?.data === "string" ? profile.data : ""}
          />
        </label>
        <button className="btn" name="action" value="business">
          Save business information
        </button>
      </ProductAction>
    </details>
  );
  const site = data.sites?.some((s) => s.latitude !== null);
  return (
    <Shell
      supplier={supplier}
      tab={tab}
      name={org.name}
      email={user.email ?? "Member"}
      sample={data.demo}
      admin={isAdmin(user)}
      unread={book.notifications.filter((n) => !n.read).length}
      inbox={<Inbox supplier={supplier} book={book} short />}
    >
      {settings()?.url.startsWith("https://") && (
        <Live organizationId={org.id} />
      )}
      {supplier &&
        !data.demo &&
        ["overview", "stock"].includes(tab) &&
        !data.stock?.some((s) => s.active) && (
          <section className="panel stack">
            <h2>Set up your supply business</h2>
            <div className="row">
              <span>
                ✓ {org.name} · {org.kind}
              </span>
              <Link className="link" href={url(true, "locations")}>
                {site ? "✓ Warehouse" : "1. Add warehouse"}
              </Link>
              <Link className="link" href={url(true, "stock") + "&add=1"}>
                2. Add first product
              </Link>
              <Link className="link" href={url(true, "stock")}>
                3. Check listing status
              </Link>
            </div>
            {business}
          </section>
        )}
      <Notice message={p.message} />
      {p.error && (
        <p role="alert" className="note">
          {p.error === "stock"
            ? "Request unavailable. Check the deadline, specifications and current stock."
            : p.error === "csv"
              ? "Import failed. Review the template, duplicate rows and existing listings."
              : "Could not save. Check for duplicate entries, reserved stock or invalid fields and retry."}
        </p>
      )}
      {p.saved && (
        <p role="status" className="pill">
          Saved
        </p>
      )}
      {tab === "overview" || tab === "analytics" ? (
        <Overview
          supplier={supplier}
          analytics={tab === "analytics"}
          data={data}
          orders={orders}
        />
      ) : tab === "settings" ? (
        <>
          <h1>Workspace settings</h1>
          <section className="panel stack">
            <h2>{org.name}</h2>
            {supplier && !data.demo && business}
            <p>
              {org.kind} · {role}
            </p>
            <p>{user.email}</p>
            <Link className="link" href={url(supplier, "locations")}>
              Manage locations
            </Link>
            <Link className="link" href={url(!supplier, "overview")}>
              Switch to {supplier ? "factory" : "supplier"}
            </Link>
            <SignOut />
          </section>
        </>
      ) : tab === "locations" ? (
        <Locations data={{ sites: data.sites }} supplier={supplier} />
      ) : tab === "notifications" ? (
        <section className="panel">
          <Inbox supplier={supplier} book={book} />
        </section>
      ) : ["orders", "dispatch", "quotes", "holds"].includes(tab) ? (
        <Orders
          supplier={supplier}
          book={book}
          tab={tab}
          filter={p.filter}
          id={p.id}
          updated={p.updated}
          fault={p.orderError}
        />
      ) : tab === "report" && r ? (
        <>
          <div className="between">
            <h1>{r.machine}</h1>
            {!r.resolved_at && (
              <Link href={"?report=" + r.id} className="btn primary">
                Find recovery options
              </Link>
            )}
          </div>
          <section className="panel stack">
            <h2>
              {r.model} · {r.urgency} · {r.resolved_at ? "Recovered" : "Open"}
            </h2>
            <p>{r.description}</p>
            <p>
              {r.quantity} ×{" "}
              {data.parts
                ?.filter((part) => part.id === r.part_id)
                .map(partLabel)}{" "}
              · Due <DateText value={r.deadline!} />
            </p>
            <p>
              {Object.entries(r.requirements ?? {})
                .map(([k, v]) => unit(k) + " " + v)
                .join(" · ")}
            </p>
            <ReportTimeline report={r} book={book} />
            {orders
              .filter((o) => o.report === r.id)
              .map((o) => (
                <Link
                  key={o.id}
                  className="link"
                  href={url(false, "orders") + "&id=" + o.id}
                >
                  {o.company} · <span className="capitalize">{o.status}</span> →
                </Link>
              ))}
          </section>
        </>
      ) : (
        <>
          <div className="between">
            <div>
              <h1>{heading}</h1>
              <p className="muted">
                {supplier
                  ? "Manage stock availability across your warehouses."
                  : tab === "search"
                    ? "Search by code, description or a printed label."
                    : "Track machine issues from reporting to recovery."}
              </p>
            </div>
            {tab === "breakdowns" && (
              <Link href={url(false, "new")} className="btn primary">
                Report breakdown
              </Link>
            )}
          </div>
          {needs && (
            <details className="panel" open={empty}>
              <summary>
                Unmatched sourcing needs · private to your organization
              </summary>
              {needs.error ? (
                <p>
                  Private requirements unavailable. Check the marketplace
                  migration.
                </p>
              ) : (
                <>
                  <ProductAction>
                    <label>
                      Part, quantity and requirements
                      <textarea
                        name="note"
                        required
                        maxLength={500}
                        defaultValue={p.q ?? ""}
                      />
                    </label>
                    <button className="btn" name="action" value="need">
                      Save private requirement
                    </button>
                  </ProductAction>
                  {(
                    (needs.data ?? []) as unknown as {
                      id: string;
                      requirement: string;
                    }[]
                  ).map((n) => (
                    <div key={n.id} className="between">
                      <p>{n.requirement}</p>
                      <ProductAction id={n.id}>
                        <button className="link" name="action" value="clear">
                          Remove requirement
                        </button>
                      </ProductAction>
                    </div>
                  ))}
                </>
              )}
            </details>
          )}
          {empty && (
            <p className="note">
              No catalogue entries available yet.{" "}
              {supplier
                ? "Add a new product or import drafts."
                : "No catalogue parts are available. Check back after a supplier publishes or contact your procurement team."}
            </p>
          )}
          {!site && (
            <div className="note between">
              Save a site before reporting a breakdown or listing inventory.
              <Link className="link" href={url(supplier, "locations")}>
                Add location
              </Link>
            </div>
          )}
          {tab === "stock" && supplier ? (
            <>
              <Metrics supplier data={data} orders={orders} compact />
              {submissions?.error && (
                <p role="alert">
                  Submission service unavailable. Ask the administrator to
                  verify migration 0011.
                </p>
              )}
              <Inventory
                key={data.as_of}
                data={{ ...data, reports: null }}
                add={!!p.add}
                bulk={!!p.import}
                filter={p.filter ?? ""}
              />
              <Submissions
                rows={(submissions?.data ?? []) as unknown as Submission[]}
                data={data}
              />
            </>
          ) : tab === "new" && !supplier ? (
            site &&
            !empty && (
              <Wizard
                data={{ parts: data.parts, sites: data.sites }}
                initial={p.part}
              />
            )
          ) : tab === "search" && !supplier ? (
            !empty && (
              <Results
                data={data}
                r={r?.resolved_at ? undefined : r}
                q={p.q ?? ""}
                params={p}
                radius={
                  [25, 50, 100, 250].includes(Number(p.radius))
                    ? Number(p.radius)
                    : 50
                }
              />
            )
          ) : (
            <section className="panel stack">
              <ReportTable reports={reports} data={tableData(data, reports)} />
            </section>
          )}
        </>
      )}
    </Shell>
  );
}
