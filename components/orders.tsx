import { DateText } from "./common";
import { url, money } from "@/lib/presentation";
import type { Report } from "@/lib/operations";
import Link from "next/link";
import { Clock3 } from "lucide-react";
import { errors, type Book, type Order } from "@/lib/orders";
import { OrderForm } from "./order-form";
const labels: Record<string, string> = {
  open: "Requested",
  confirmed: "Stock confirmed",
  quoted: "Quoted",
  reserved: "Reserved",
  ready: "Ready for collection",
  dispatched: "Dispatched",
  delivered: "Awaiting receipt",
  issue: "Quantity issue",
  completed: "Receipt confirmed",
  rejected: "Rejected",
  cancelled: "Cancelled",
  expired: "Expired",
  closed: "Closed",
};
const saved: Record<string, string> = {
  confirm: "Stock confirmed",
  quote: "Quotation sent",
  revise: "Revision requested",
  cancel: "Request cancelled",
  reject: "Request rejected",
  decline: "Quotation declined",
  accept: "Quotation accepted and stock reserved",
  ready: "Preparation recorded",
  dispatch: "Dispatch recorded and stock deducted",
  deliver: "Delivery recorded",
  receive: "Receipt confirmed",
  recover: "Recovery recorded",
  issue: "Quantity issue reported",
  mark: "Notification read",
  mark_all: "Notifications read",
  sweep: "Expired holds reconciled",
};
const stamp = (v: string) => <DateText value={v} />;
const duration = (from: string, to: string) => {
  const s = Math.max(0, Math.floor((Date.parse(to) - Date.parse(from)) / 1000));
  return s < 60
    ? s + "s"
    : Math.floor(s / 3600) + "h " + Math.floor((s % 3600) / 60) + "m";
};
function Field({
  name,
  label,
  type = "text",
  value,
  optional = false,
}: {
  name: string;
  label: string;
  type?: string;
  value?: string | number;
  optional?: boolean;
}) {
  return (
    <label>
      {label}
      <input
        name={name}
        type={type}
        required={!optional}
        min={type === "number" ? 0 : undefined}
        step={
          type === "number"
            ? ["price", "charges", "usual", "extra"].includes(name)
              ? ".01"
              : "1"
            : undefined
        }
        defaultValue={value}
        maxLength={500}
      />
    </label>
  );
}
function history(o: Order) {
  return o.events.some((e) => e.label === "Availability requested")
    ? o.events
    : [
        { label: "Availability requested", at: o.created, note: null },
        ...o.events,
      ];
}
export function ReportTimeline({
  book,
  report,
}: {
  book: Book;
  report: Report;
}) {
  const events = book.orders
    .filter((o) => o.report === report.id)
    .flatMap((o) =>
      history(o).map((e) => ({
        ...e,
        label: o.company + " · " + o.code + " · " + e.label,
      })),
    )
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return (
    <Timeline
      title="Breakdown history"
      start={report.created_at}
      end={report.resolved_at ?? book.now}
      entries={events}
    />
  );
}
function Timeline({
  start,
  end,
  entries,
  title,
}: {
  start: string;
  end: string;
  entries: Order["events"];
  title: string;
}) {
  const events = [
    { label: "Breakdown reported", at: start, note: null },
    ...entries,
  ];
  return (
    <details className="mt-3">
      <summary>
        {title} · {duration(start, end)} elapsed
      </summary>
      <p className="my-2 text-sm">
        Elapsed workflow time. Machine downtime is not independently measured.
      </p>
      <ol className="ml-2 border-l-2 border-teal-500">
        {events.map((e, index) => (
          <li key={index} className="relative pb-3 pl-5">
            <span className="absolute -left-1.5 top-1.5 size-2.5 rounded-full bg-teal-700" />
            <strong>{e.label}</strong>
            <p className="text-sm text-slate-600">
              {stamp(e.at)}{" "}
              {index > 0 && " · +" + duration(events[index - 1].at, e.at)}
            </p>
            {e.note && <p>{e.note}</p>}
          </li>
        ))}
      </ol>
    </details>
  );
}
function Actions({ o, now }: { o: Order; now: string }) {
  const q = o.quotes[0],
    s = o.status;
  const props = { request: o.id, supplier: o.incoming };
  if (o.recovered) return null;
  if (
    o.hold?.status === "held" &&
    Date.parse(o.hold.expires) <= Date.parse(now)
  )
    return (
      <OrderForm
        op="sweep"
        label="Release expired holds"
        supplier={o.incoming}
      />
    );
  if (s === "quoted" && q && Date.parse(q.valid_until) <= Date.parse(now))
    return (
      <OrderForm {...props} op="expire_quote" label="Close expired quotation" />
    );
  if (o.incoming)
    return (
      <>
        {["open", "confirmed", "quoted"].includes(s) && (
          <>
            <OrderForm
              {...props}
              op="confirm"
              label={
                s === "open" ? "Confirm availability" : "Refresh confirmation"
              }
              confirm={
                "Confirm you physically counted " +
                o.on_hand +
                " units? This does not reserve stock."
              }
            >
              <input type="hidden" name="count" value={o.on_hand ?? ""} />
            </OrderForm>
            {s !== "open" && (
              <details className="rounded-lg border p-4">
                <summary>
                  {s === "quoted" ? "Update quotation" : "Prepare quotation"}
                </summary>
                <OrderForm
                  {...props}
                  op="quote"
                  quote={q?.id}
                  label="Send quotation"
                >
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <Field
                      name="quantity"
                      label="Confirmed quantity"
                      type="number"
                      value={o.quantity}
                    />
                    <Field
                      name="price"
                      label="Quoted unit price"
                      type="number"
                      value={q?.unit_price}
                    />
                    <Field
                      name="currency"
                      label="Currency (3 uppercase letters)"
                      value={q?.currency ?? "EUR"}
                    />
                    <Field
                      name="charges"
                      label="Additional charges"
                      type="number"
                      value={q?.charges ?? 0}
                    />
                    <Field
                      name="prep"
                      label="Preparation hours"
                      type="number"
                      value={q?.preparation_hours}
                    />
                    <Field
                      name="transit"
                      label="Transit hours (optional)"
                      type="number"
                      optional
                      value={q?.transit_hours ?? undefined}
                    />
                    <Field
                      name="hours"
                      label="Total fulfilment hours"
                      type="number"
                      value={q?.fulfilment_hours}
                    />
                    <Field
                      name="valid_until"
                      label="Valid until (UTC)"
                      type="datetime-local"
                    />
                    <Field
                      name="note"
                      label="Quotation note (optional)"
                      optional
                    />
                  </div>
                </OrderForm>
              </details>
            )}
            <details>
              <summary>Reject request</summary>
              <OrderForm
                {...props}
                op="reject"
                label="Submit rejection"
                confirm="Reject this request?"
              >
                <Field name="note" label="Rejection reason" />
              </OrderForm>
            </details>
          </>
        )}
        {s === "reserved" && (
          <OrderForm {...props} op="ready" label="Mark ready for collection" />
        )}
        {s === "ready" && (
          <OrderForm
            {...props}
            op="dispatch"
            label="Dispatch reserved stock"
            confirm={
              "Dispatch and deduct " + o.quantity + " units from inventory?"
            }
          >
            <Field name="method" label="Delivery method" />
            <Field
              name="tracking"
              label="Tracking reference (optional)"
              optional
            />
            <Field
              name="arrival"
              label="Estimated arrival (UTC, optional)"
              type="datetime-local"
              optional
            />
            <Field
              name="note"
              label="Handover instructions (optional)"
              optional
            />
          </OrderForm>
        )}
        {s === "dispatched" && (
          <OrderForm
            {...props}
            op="deliver"
            label="Report delivery or handover"
            confirm="Report delivery to the requester?"
          />
        )}
      </>
    );
  return (
    <>
      {s === "quoted" && q && (
        <>
          <OrderForm
            {...props}
            op="accept"
            quote={q.id}
            label="Accept and reserve"
            confirm={
              "Accept " +
              q.total +
              " " +
              q.currency +
              " and reserve " +
              q.quantity +
              " units?"
            }
          >
            <label className="flex! items-center">
              <input type="checkbox" name="validated" required />I verified
              application suitability with engineering.
            </label>
          </OrderForm>
          <details>
            <summary>Request revised terms</summary>
            <OrderForm
              {...props}
              op="revise"
              quote={q.id}
              label="Send revision request"
            >
              <Field name="note" label="Requested changes" />
            </OrderForm>
          </details>
          <OrderForm
            {...props}
            op="decline"
            quote={q.id}
            label="Decline quotation"
            confirm="Decline the quotation and close this request?"
          />
        </>
      )}
      {["open", "confirmed", "quoted", "reserved", "ready"].includes(s) && (
        <OrderForm
          {...props}
          op="cancel"
          label="Cancel request"
          confirm="Cancel this request and release any held stock?"
        />
      )}
      {s === "delivered" && (
        <details>
          <summary>Report quantity issue</summary>
          <OrderForm {...props} op="issue" label="Report issue">
            <Field name="note" label="Received quantity and issue" />
          </OrderForm>
        </details>
      )}
      {["delivered", "issue"].includes(s) && (
        <OrderForm
          {...props}
          op="receive"
          label="Confirm receipt"
          confirm="Confirm full receipt and close any quantity issue?"
        />
      )}
      {s === "completed" && (
        <OrderForm
          {...props}
          op="recover"
          label="Record machine recovery"
          confirm="Confirm the machine is operational again?"
        >
          <p>
            Optional estimate uses the report hourly rate and elapsed workflow
            hours.
          </p>
          <Field
            name="usual"
            label="Conventional sourcing hours (optional)"
            type="number"
            optional
          />
          <Field
            name="extra"
            label="Extra sourcing cost in EUR (optional)"
            type="number"
            optional
          />
        </OrderForm>
      )}
    </>
  );
}
export function Inbox({
  book,
  supplier,
  short = false,
}: {
  book: Book;
  supplier: boolean;
  short?: boolean;
}) {
  const unread = book.notifications.filter((n) => !n.read).length;
  return (
    <div className="stack">
      <div className="between">
        <h2>Notifications · {unread} unread</h2>
        {unread > 0 && (
          <OrderForm
            supplier={supplier}
            op="mark_all"
            label="Mark all as read"
          />
        )}
      </div>
      {!book.notifications.length && <p>No notifications yet.</p>}
      {book.notifications.slice(0, short ? 5 : undefined).map((n) => (
        <div
          className={
            "between border-b border-slate-200 pb-3 " +
            (n.read ? "text-slate-500" : "font-semibold text-teal-800")
          }
          key={n.id}
        >
          <Link href={url(n.incoming, "orders") + "&id=" + n.request}>
            {n.message}
            <small className="block">{stamp(n.created)}</small>
          </Link>
          {!n.read && (
            <OrderForm
              op="mark"
              notification={n.id}
              supplier={supplier}
              label="Mark as read"
            />
          )}
        </div>
      ))}
    </div>
  );
}
const stages = [
  "Requested",
  "Confirmed",
  "Quoted",
  "Reserved",
  "Dispatched",
  "Delivered",
  "Recovered",
];
function Steps({ o }: { o: Order }) {
  const index = o.recovered
    ? 6
    : [
        "open",
        "confirmed",
        "quoted",
        "reserved",
        "dispatched",
        "delivered",
      ].indexOf(
        o.status === "ready"
          ? "reserved"
          : ["completed", "issue"].includes(o.status)
            ? "delivered"
            : o.status,
      );
  return index < 0 ? null : (
    <ol className="order-steps">
      {stages.map((s, i) => (
        <li
          className={
            "grow text-xs font-semibold py-2 border-t-4 " +
            (i <= index
              ? "border-teal-600 text-teal-800"
              : "border-slate-200 text-slate-500")
          }
          key={s}
        >
          {s}
        </li>
      ))}
    </ol>
  );
}
export function Orders({
  book,
  supplier,
  updated,
  fault,
  tab,
  id,
  filter,
}: {
  book: Book;
  supplier: boolean;
  updated?: string;
  fault?: string;
  tab: string;
  id?: string;
  filter?: string;
}) {
  const groups: Record<string, string[]> = {
    All: [],
    New: ["open"],
    "Awaiting quotation": ["confirmed"],
    Quoted: ["quoted"],
    Reserved: ["reserved"],
    "In fulfilment": ["ready", "dispatched", "delivered", "issue"],
    Completed: ["completed"],
    Closed: ["closed", "expired", "rejected", "cancelled"],
  };
  const active =
    filter && Object.hasOwn(groups, filter)
      ? filter
      : tab === "quotes"
        ? "Quoted"
        : tab === "holds"
          ? "Reserved"
          : tab === "dispatch"
            ? "In fulfilment"
            : "All";
  const orders = book.orders.filter(
    (o) =>
      o.incoming === supplier &&
      (id
        ? o.id === id
        : !groups[active].length || groups[active].includes(o.status)),
  );
  return (
    <section className="stack">
      <div className="between">
        <h1>
          {tab === "quotes"
            ? "Quotations"
            : tab === "holds"
              ? "Reservations"
              : tab === "dispatch"
                ? "Fulfilment"
                : supplier
                  ? "Incoming requests"
                  : "Requests & orders"}
        </h1>
        {id && (
          <Link className="link" href={url(supplier, "orders")}>
            All requests
          </Link>
        )}
      </div>
      {!id && (
        <div className="tabs">
          {Object.keys(groups).map((g) => (
            <Link
              aria-current={active === g ? "page" : undefined}
              key={g}
              href={
                url(supplier, "orders") + "&filter=" + encodeURIComponent(g)
              }
            >
              {g}
            </Link>
          ))}
        </div>
      )}
      {fault && (
        <p role="alert" className="panel text-red-800">
          {Object.hasOwn(errors, fault) ? errors[fault] : errors.failure}
        </p>
      )}
      {updated && (
        <p role="status" className="panel text-teal-800">
          {Object.hasOwn(saved, updated) ? saved[updated] : "Updated"}
        </p>
      )}
      {!orders.length && (
        <p className="panel">
          No requests in this view.{" "}
          <Link
            className="link"
            href={url(supplier, supplier ? "stock" : "breakdowns")}
          >
            {supplier ? "Manage inventory" : "View breakdowns"}
          </Link>
        </p>
      )}
      {orders.map((o) =>
        !id ? (
          <Link
            className="panel between"
            key={o.id}
            href={url(supplier, "orders") + "&id=" + o.id}
          >
            <div>
              <h3>
                {o.code}
                <span className="block mt-2 text-sm font-semibold text-slate-700">
                  {o.company} · {o.quantity} units requested
                </span>
              </h3>
              <p className="muted mt-1">
                {o.urgency} · Due {stamp(o.deadline)}
              </p>
            </div>
            <span className="pill">
              {o.recovered ? "Recovered" : labels[o.status]}
            </span>
            <span className="link">
              {o.incoming && o.status === "open"
                ? "Review request"
                : o.status === "quoted"
                  ? "View quotation"
                  : "View details"}{" "}
              →
            </span>
          </Link>
        ) : (
          <article
            id={"order-" + o.id}
            key={o.id}
            className="panel grid min-w-0 gap-3 scroll-mt-32"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-bold text-xl">
                {o.code}
                <span className="block mt-2 text-sm font-semibold text-slate-700">
                  {o.company} · {o.quantity} units requested
                </span>
              </h3>
              <span
                className={
                  o.recovered ? "pill" : "pill bg-amber-100! text-amber-900!"
                }
              >
                {o.recovered ? "Recovered" : (labels[o.status] ?? o.status)}
              </span>
            </div>
            <Steps o={o} />
            <p>
              {o.description} · Required part <strong>{o.required}</strong> ·{" "}
              <span className="capitalize">{o.urgency}</span>
            </p>
            <p className="text-sm text-slate-600">
              <Clock3 className="inline" size={16} /> Requested{" "}
              {stamp(o.created)} · Due {stamp(o.deadline)}
            </p>
            <p>
              {o.site} · {o.condition} · {o.available ?? "Inactive"} available ·
              Counted {o.counted ? stamp(o.counted) : "unconfirmed"}
            </p>
            {o.incoming && <p>On hand · {o.on_hand}</p>}
            {o.confirmed && <p>Supplier confirmed {stamp(o.confirmed)}</p>}
            {o.message && (
              <p className="border-l-4 border-teal-500 pl-3">{o.message}</p>
            )}
            {o.report && (
              <Link
                className="underline"
                href={url(false, "report") + "&id=" + o.report}
              >
                View report
              </Link>
            )}
            {o.quotes.map((q, index) => (
              <details
                open={index === 0}
                key={q.id}
                className="bg-slate-50 rounded-lg p-4 leading-7"
              >
                <summary>
                  Quote {q.revision} · {money(q.total, q.currency)} ·{" "}
                  <span className="capitalize">{q.status}</span>
                </summary>
                <p>
                  {q.quantity} × {money(q.unit_price, q.currency)} +{" "}
                  {money(q.charges, q.currency)} charges · Valid until{" "}
                  {stamp(q.valid_until)}
                </p>
                <p>
                  Preparation {q.preparation_hours} h · Transit{" "}
                  {q.transit_hours ?? "unknown"} · Fulfilment{" "}
                  {q.fulfilment_hours} h
                </p>
                {q.message && <p>{q.message}</p>}
              </details>
            ))}
            {o.hold && (
              <p className="rounded-lg bg-teal-50 p-3">
                Reservation <span className="capitalize">{o.hold.status}</span>{" "}
                · {o.hold.quantity} units · {stamp(o.hold.created)} · Original
                expiry {stamp(o.hold.expires)}
              </p>
            )}
            {o.method && (
              <p>
                Manually reported · {o.method} {o.tracking} ·{" "}
                {o.arrival && Number.isFinite(Date.parse(o.arrival)) ? (
                  <>ETA {stamp(o.arrival)}</>
                ) : (
                  "Arrival time not specified"
                )}{" "}
                {o.handover}
              </p>
            )}
            {o.benefit !== null && (
              <p>
                Estimated net downtime benefit {money(o.benefit)} · based on
                reported assumptions
              </p>
            )}
            {o.events.at(-1)?.note && (
              <p>Latest update · {o.events.at(-1)?.note}</p>
            )}
            <div className="grid gap-3">
              <Actions o={o} now={book.now} />
            </div>
            <Timeline
              title="Recovery timeline"
              start={o.reported}
              end={o.recovered ?? book.now}
              entries={history(o)}
            />
          </article>
        ),
      )}
    </section>
  );
}
