import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Package,
  PackageCheck,
  Clock3,
  ArrowRightLeft,
  ScanLine,
  Search,
  Plus,
  Boxes,
  Truck,
  FileText,
} from "lucide-react";
import type { Data } from "@/lib/operations";
import type { Order } from "@/lib/orders";
import { ongoing, url, tableData } from "@/lib/presentation";
import { DateText } from "./common";
import { ReportTable } from "./records";
export function Metrics({
  supplier,
  data,
  orders,
  compact = false,
}: {
  supplier: boolean;
  data: Data;
  orders: Order[];
  compact?: boolean;
}) {
  const stock = data.stock ?? [],
    reports = data.reports ?? [],
    open = reports.filter((r) => !r.resolved_at);
  const count = (...s: string[]) =>
    orders.filter((o) => s.includes(o.status)).length;
  const held = orders
    .filter((o) => o.hold?.status === "held")
    .reduce((n, o) => n + o.quantity, 0);
  const stats = supplier
    ? ([
        [
          "Available units",
          stock.reduce((n, s) => n + s.on_hand - s.reserved, 0),
          Boxes,
          "Across all sites",
        ],
        [
          "Reserved units",
          stock.reduce((n, s) => n + s.reserved, 0),
          Package,
          "Stock on hold",
        ],
        [
          "Published listings",
          stock.filter((s) => s.active).length,
          CheckCircle2,
          "Visible to buyers",
        ],
        [
          "Fulfilled units",
          orders
            .filter((o) => o.hold?.status === "fulfilled")
            .reduce((n, o) => n + o.quantity, 0),
          Truck,
          "Dispatched",
        ],
        ["Pending requests", count("open", "confirmed"), Clock3, "To review"],
        ["Quotations", count("quoted"), FileText, "Awaiting acceptance"],
        ["Ready to dispatch", count("ready"), PackageCheck, "Prepared orders"],
        [
          "Completed orders",
          count("completed"),
          CheckCircle2,
          "Receipt confirmed",
        ],
      ] as const)
    : ([
        [
          "Open breakdowns",
          open.length,
          AlertTriangle,
          open.filter((r) => r.urgency === "critical").length + " critical",
        ],
        [
          "Recovered",
          reports.length - open.length,
          CheckCircle2,
          "Completed recoveries",
        ],
        [
          "Active requests",
          orders.filter((o) => ongoing(o.status)).length,
          ArrowRightLeft,
          "In progress",
        ],
        ["Reserved parts", held, Package, "Units on hold"],
        [
          "Parts received",
          orders
            .filter((o) => o.status === "completed")
            .reduce((n, o) => n + o.quantity, 0),
          PackageCheck,
          "Fulfilled units",
        ],
      ] as const);
  return (
    <div className={supplier ? "metrics supply" : "metrics"}>
      {stats
        .slice(0, compact ? 4 : undefined)
        .map(([label, value, Icon, hint]) => (
          <div className="panel metric" key={label}>
            <div className="between muted">
              <span>{label}</span>
              <Icon />
            </div>
            <b>{value}</b>
            <small>{hint}</small>
          </div>
        ))}
    </div>
  );
}
export function Overview({
  supplier: s,
  data,
  orders,
  analytics,
}: {
  supplier: boolean;
  data: Data;
  orders: Order[];
  analytics: boolean;
}) {
  const stock = data.stock ?? [],
    reports = data.reports ?? [],
    active = orders.filter((o) => ongoing(o.status)),
    now = Date.parse(data.as_of);
  const deadlines = active
    .filter((o) => Date.parse(o.deadline) > now)
    .sort((a, b) => a.deadline.localeCompare(b.deadline));
  const events = orders
    .flatMap((o) => o.events.map((e) => ({ ...e, o })))
    .sort((a, b) => b.at.localeCompare(a.at));
  const done = reports.filter((r) => r.resolved_at);
  const alerts = stock.filter(
    (i) =>
      !i.last_confirmed_at || now - Date.parse(i.last_confirmed_at) > 86400000,
  );
  return (
    <>
      <div className="between">
        <div>
          <h1>
            {analytics
              ? "Performance analytics"
              : s
                ? "Supply overview"
                : "Operations overview"}
          </h1>
          <p className="muted mt-1">
            {s
              ? "Monitor stock, incoming demand and fulfilment."
              : "Manage breakdowns, spare parts and recovery operations."}
          </p>
        </div>
        <div className="row">
          {s && (
            <Link href={url(true, "stock") + "&import=1"} className="btn">
              Import CSV
            </Link>
          )}
          <Link
            href={s ? url(true, "stock") + "&add=1" : url(false, "new")}
            className="btn primary"
          >
            <Plus />
            {s
              ? data.demo
                ? "Add inventory"
                : "Add product"
              : "Report breakdown"}
          </Link>
        </div>
      </div>
      <Metrics supplier={s} data={data} orders={orders} />
      {!s && !analytics && (
        <section className="banner">
          <h2>Find the right spare part, faster.</h2>
          <p className="mt-1 mb-4 text-teal-50">
            Search by description, part number or label photograph.
          </p>
          <form action="/factory/recovery" className="row">
            <input type="hidden" name="tab" value="search" />
            <input
              className="flex-1 basis-64"
              name="q"
              aria-label="Search spare parts"
              placeholder="e.g. Sealed bearing with 25 mm bore"
            />
            <button className="btn primary">
              <Search />
              Find parts
            </button>
            <Link className="btn ghost" href={url(false, "search") + "&scan=1"}>
              <ScanLine />
              Scan label
            </Link>
          </form>
        </section>
      )}
      {s && alerts.length > 0 && (
        <div className="note between">
          <span>{alerts.length} listings need a physical stock check.</span>
          <Link className="link" href={url(true, "stock") + "&filter=verify"}>
            Review stock
          </Link>
        </div>
      )}
      {!s && !analytics && (
        <section className="panel stack">
          <div className="between">
            <h2>Recent breakdowns</h2>
            <Link className="link" href={url(false, "breakdowns")}>
              View all →
            </Link>
          </div>
          <ReportTable
            reports={reports.slice(0, 4)}
            data={tableData(data, reports.slice(0, 4))}
            compact
          />
        </section>
      )}
      {analytics && (
        <section className="panel stack">
          <h2>{s ? "Fulfilment stages" : "Recovery performance"}</h2>
          {(s
            ? [
                "open",
                "confirmed",
                "quoted",
                "reserved",
                "ready",
                "dispatched",
                "delivered",
                "completed",
              ]
            : ["Open", "Recovered"]
          ).map((t) => {
            const count = s
              ? orders.filter((o) => o.status === t).length
              : t === "Open"
                ? reports.length - done.length
                : done.length;
            return (
              <div className="row capitalize" key={t}>
                <span className="w-24">{t}</span>
                <progress
                  className="flex-1 accent-teal-700 min-w-0"
                  max={(s ? orders : reports).length || 1}
                  value={count}
                  aria-label={t}
                />
                {count}
              </div>
            );
          })}
        </section>
      )}
      <div className="grid gap-4 xl:grid-cols-2">
        <section className="panel stack content-start">
          <div className="between">
            <h2>{s ? "Incoming" : "Active"} requests</h2>
            <Link className="link" href={url(s, "orders")}>
              View all →
            </Link>
          </div>
          {!active.length && (
            <p className="muted">
              {s
                ? "Publish stock to receive requests."
                : "Find a supplier from an open breakdown to start a request."}
            </p>
          )}
          {active.slice(0, 4).map((o) => (
            <Link
              className="between"
              key={o.id}
              href={url(s, "orders") + "&id=" + o.id}
            >
              {o.company} · {o.quantity} × {o.code}
              <span className="pill capitalize">{o.status}</span>
            </Link>
          ))}
        </section>
        <section className="panel stack content-start">
          <h2>Recent activity</h2>
          {events.slice(0, 4).map(({ o, label, at }, i) => (
            <Link
              className="between"
              key={i}
              href={url(s, "orders") + "&id=" + o.id}
            >
              {label} · {o.code}
              <small className="muted">
                <DateText value={at} />
              </small>
            </Link>
          ))}
          {!events.length && (
            <p className="muted">Order updates will appear here.</p>
          )}
        </section>
        <section className="panel stack">
          <h2>Upcoming deadlines</h2>
          {deadlines.slice(0, 4).map((o) => (
            <Link
              className="between"
              key={o.id}
              href={url(s, "orders") + "&id=" + o.id}
            >
              {o.company} · {o.code}
              <DateText value={o.deadline} />
            </Link>
          ))}
          {!deadlines.length && (
            <p className="muted">No upcoming order deadlines.</p>
          )}
        </section>
        {!s && (
          <section className="panel stack">
            <h2>Recovery performance</h2>
            <p>
              {done.length} of {reports.length} breakdowns resolved.
            </p>
            {!!done.length && (
              <p>
                Average workflow time ·{" "}
                {(
                  done.reduce(
                    (n, r) =>
                      n + Date.parse(r.resolved_at!) - Date.parse(r.created_at),
                    0,
                  ) /
                  done.length /
                  3600000
                ).toFixed(1)}{" "}
                hours
              </p>
            )}
          </section>
        )}
      </div>
    </>
  );
}
