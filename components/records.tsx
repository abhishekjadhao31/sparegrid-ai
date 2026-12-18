"use client";
import { useState, useRef } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { Plus, Upload, CircleDot } from "lucide-react";
import { Modal, DateText } from "./common";
import {
  partLabel,
  display,
  money,
  url,
  type tableData,
} from "@/lib/presentation";
import { PartPicker } from "./part-picker";
import { Imports, AddProduct } from "./products";
import type { Data, Report, Stock } from "@/lib/operations";
import { mutate } from "@/app/operations";
import { Button } from "./ui/button";
function Save({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return <Button disabled={pending}>{pending ? "Saving…" : label}</Button>;
}
function fields(...pairs: string[][]) {
  return pairs.map(([name, label, type = "text", value, min]) => (
    <label key={name}>
      {label}
      <input
        name={name}
        defaultValue={value}
        maxLength={120}
        type={type}
        required={!["manufacturer", "part_number"].includes(name)}
        step={type === "number" ? "any" : undefined}
        min={min}
      />
    </label>
  ));
}
function Form({
  action,
  supplier,
  children,
}: {
  action: "stock" | "remove" | "confirm" | "site" | "report";
  supplier?: boolean;
  children: React.ReactNode;
}) {
  return (
    <form action={mutate} className="account md:grid-cols-2 mt-4">
      <input type="hidden" name="action" value={action} />
      <input
        type="hidden"
        name="view"
        value={supplier ? "supplier" : "factory"}
      />
      {children}
      <Save
        label={
          {
            stock: "Save listing",
            site: "Save location",
            report: "Report breakdown",
            confirm: "Confirm physical count",
            remove: "Delete listing",
          }[action]
        }
      />
    </form>
  );
}
function selector(data: Data, s?: Stock) {
  return (
    <>
      <PartPicker parts={data.parts ?? []} locked={s?.part_id} />
      <label>
        Location
        <select name="location_id" defaultValue={s?.location_id} required>
          {data.sites
            ?.filter((l) => l.latitude !== null)
            .map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
        </select>
      </label>
    </>
  );
}
function Listing({ data, s }: { data: Data; s?: Stock }) {
  return (
    <Form action="stock" supplier>
      {s && <input type="hidden" name="id" value={s.id} />}
      {selector(data, s)}
      {fields(
        ["on_hand", "On hand", "number", String(s?.on_hand ?? 0), "0"],
        ["price", "Unit price (€)", "number", String(s?.price ?? 0), "0"],
        [
          "fulfilment_hours",
          "Estimated fulfilment (whole hours)",
          "number",
          String(s?.fulfilment_hours ?? 1),
          "1",
        ],
      )}
      <label>
        Condition
        <select name="condition" defaultValue={s?.condition}>
          {["new", "used", "refurbished"].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        <input name="active" type="checkbox" defaultChecked={s?.active} />
        Publish stock and exact site coordinates to members
      </label>
      <label>
        <input name="surplus" type="checkbox" defaultChecked={s?.surplus} />
        Surplus
      </label>
    </Form>
  );
}
export function Wizard({
  data,
  initial,
}: {
  data: Pick<Data, "parts" | "sites">;
  initial?: string;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [step, go] = useState(0),
    [review, show] = useState<string[]>([]);
  const [requirements, saveSpecs] = useState("{}");
  const steps = ["Machine", "Spare part", "Priority & site", "Review"];
  function next() {
    const el = form.current!;
    for (const input of el.querySelectorAll<HTMLInputElement>(
      "fieldset:not([hidden]) input,fieldset:not([hidden]) select",
    )) {
      if (input.name === "deadline")
        input.setCustomValidity(
          Date.parse(input.value + "Z") <= Date.now()
            ? "Choose a future time in UTC."
            : "",
        );
      if (input.type === "text" || input.type === "textarea")
        input.setCustomValidity(
          input.required && !input.value.trim() ? "Enter a value." : "",
        );
      if (!input.reportValidity()) return;
    }
    const d = new FormData(el);
    const req = Object.fromEntries(
      Array.from(el.querySelectorAll<HTMLInputElement>("[data-spec]"), (i) => [
        i.dataset.spec!,
        i.type === "number"
          ? i.valueAsNumber
          : i.dataset.kind === "boolean"
            ? i.value === "true"
            : i.value,
      ]),
    );
    saveSpecs(JSON.stringify(req));
    show([
      String(d.get("machine")) + " · " + d.get("model"),
      String(d.get("description")),
      d.get("quantity") +
        " × " +
        partLabel(data.parts?.find((p) => p.id === d.get("part_id"))),
      Object.entries(req)
        .map(([k, v]) => k.replaceAll("_", " ") + " " + v)
        .join(" · "),
      String(d.get("urgency")) +
        " · " +
        data.sites?.find((p) => p.id === d.get("location_id"))?.name,
      String(d.get("deadline")).replace("T", " ") + " UTC",
    ]);
    go(step + 1);
  }
  return (
    <section className="panel stack max-w-3xl">
      <div className="row">
        {steps.map((s, i) => (
          <span key={s} className={i === step ? "pill" : "muted"}>
            {i + 1}. {s}
          </span>
        ))}
      </div>
      <form
        className="account"
        action={mutate}
        ref={form}
        noValidate
        onSubmit={(e) => {
          if (step !== 3) {
            e.preventDefault();
            next();
          }
        }}
      >
        <input type="hidden" name="action" value="report" />
        <input name="requirements" type="hidden" value={requirements} />
        <fieldset hidden={step !== 0} className="stack">
          <h2>What stopped working?</h2>
          {fields(["machine", "Machine name"], ["model", "Machine model"])}
          <label>
            Breakdown description
            <textarea
              maxLength={3000}
              required
              rows={4}
              name="description"
              placeholder="Describe the failure without sensitive details."
            />
          </label>
          <p className="muted">Shared with suppliers you contact.</p>
        </fieldset>
        <fieldset hidden={step !== 1} className="grid sm:grid-cols-2 gap-4">
          <PartPicker parts={data.parts ?? []} specs initial={initial} />
          {fields(
            ["manufacturer", "Manufacturer (optional)"],
            ["part_number", "Manufacturer part number (optional)"],
          )}
          <label>
            Required quantity
            <input
              required
              name="quantity"
              type="number"
              min="1"
              defaultValue="1"
            />
          </label>
        </fieldset>
        <fieldset hidden={step !== 2} className="stack">
          <label>
            Urgency
            <select name="urgency">
              <option>normal</option>
              <option>urgent</option>
              <option>critical</option>
            </select>
          </label>
          <label>
            Location
            <select name="location_id" required>
              {data.sites
                ?.filter((l) => l.latitude !== null)
                .map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Delivery deadline (UTC)
            <input required type="datetime-local" name="deadline" />
          </label>
          <label>
            Downtime €/hour (use 0 if unknown)
            <input
              name="hourly_cost"
              defaultValue="0"
              type="number"
              required
              min="0"
              step=".01"
            />
          </label>
        </fieldset>
        <fieldset hidden={step !== 3} className="stack">
          <h2>Review breakdown</h2>
          {review.map((s, i) => (
            <p key={i}>{s}</p>
          ))}
        </fieldset>
        <div className="between">
          {step > 0 ? (
            <button type="button" className="btn" onClick={() => go(step - 1)}>
              Back
            </button>
          ) : (
            <Link href={url(false, "breakdowns")} className="link">
              Cancel
            </Link>
          )}
          {step === 3 ? (
            <Save label="Report breakdown" />
          ) : (
            <button type="button" className="btn primary" onClick={next}>
              Continue
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
export function ReportTable({
  reports,
  data,
  compact = false,
}: {
  reports: Report[];
  data: ReturnType<typeof tableData>;
  compact?: boolean;
}) {
  const [status, set] = useState(""),
    [query, search] = useState(""),
    [priority, pick] = useState(""),
    [day, date] = useState("");
  const rows = reports.filter(
    (r) =>
      (!status || (status === "Open") === !r.resolved_at) &&
      (!priority || priority === r.urgency) &&
      (!day || r.created_at.startsWith(day)) &&
      [
        r.machine,
        r.model,
        data.parts?.find((p) => p.id === r.part_id)?.code,
        data.parts?.find((p) => p.id === r.part_id)?.label,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const headers = compact
    ? ["Machine", "Required part", "Priority", "Status", "Action"]
    : [
        "Machine",
        "Required part",
        "Priority",
        "Status",
        "Age",
        "Deadline",
        "Action",
      ];
  return (
    <>
      {!compact && (
        <>
          <div className="tabs">
            {["", "Open", "Resolved"].map((s) => (
              <button
                className={"btn " + (s === status ? "primary" : "")}
                key={s}
                onClick={() => set(s)}
              >
                {s || "All"}
              </button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="search"
              aria-label="Search breakdowns"
              placeholder="Machine, model or part code"
              onChange={(e) => search(e.target.value)}
            />
            <select
              aria-label="Filter priority"
              onChange={(e) => pick(e.target.value)}
            >
              <option value="">All priorities</option>
              <option>critical</option>
              <option>urgent</option>
              <option>normal</option>
            </select>
            <label className="row">
              Reported (UTC)
              <input
                className="flex-1"
                type="date"
                onChange={(e) => date(e.target.value)}
              />
            </label>
          </div>
        </>
      )}
      {!rows.length ? (
        <p className="muted">
          No matching breakdowns.{" "}
          <Link className="link" href={url(false, "new")}>
            Report a breakdown
          </Link>
        </p>
      ) : (
        <div className="gridtable">
          <table>
            <thead>
              <tr>
                {headers.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const detail = url(false, "report") + "&id=" + r.id;
                return (
                  <tr key={r.id}>
                    <td>
                      <Link className="font-bold" href={detail}>
                        {r.machine}
                      </Link>
                      <small>
                        {data.sites?.find((l) => l.id === r.location_id)?.name}{" "}
                        · {r.model}
                      </small>
                    </td>
                    <td data-label="Part">
                      {r.quantity} ×{" "}
                      <strong>
                        {data.parts?.find((p) => p.id === r.part_id)?.label}
                      </strong>
                    </td>
                    <td
                      data-label="Priority"
                      className={
                        "capitalize " +
                        (r.urgency === "critical" ? "text-red-700" : "")
                      }
                    >
                      {r.urgency}
                    </td>
                    <td data-label="Status">
                      <span
                        className={
                          "pill " +
                          (!r.resolved_at
                            ? "bg-amber-100! text-amber-900!"
                            : "")
                        }
                      >
                        {r.resolved_at ? "Recovered" : "Open"}
                      </span>
                    </td>
                    {!compact && (
                      <>
                        <td data-label="Age">
                          {Math.floor(
                            (Date.parse(data.as_of) -
                              Date.parse(r.created_at)) /
                              3600000,
                          )}{" "}
                          h
                        </td>
                        <td data-label="Due">
                          <DateText value={r.deadline!} />
                        </td>
                      </>
                    )}
                    <td data-label="Action">
                      <Link
                        className="link"
                        href={
                          r.resolved_at
                            ? detail
                            : "/factory/recovery?report=" + r.id
                        }
                      >
                        {r.resolved_at ? "View details" : "Find parts"}
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
export function Inventory({
  data,
  add,
  bulk,
  filter,
}: {
  data: Data;
  add: boolean;
  bulk: boolean;
  filter: string;
}) {
  const [q, search] = useState(""),
    [status, set] = useState(filter),
    [page, go] = useState(0),
    [id, edit] = useState("");
  const selected = data.stock?.find((s) => s.id === id);
  const needs = (s: Stock) =>
    !s.last_confirmed_at ||
    Date.parse(data.as_of) - Date.parse(s.last_confirmed_at) > 86400000;
  const rows = (data.stock ?? []).flatMap((s) => {
    const part = data.parts?.find((p) => p.id === s.part_id),
      site = data.sites?.find((l) => l.id === s.location_id)?.name;
    if (
      !part ||
      ![
        display(part),
        part.code,
        part.manufacturer_number,
        part.manufacturer,
        site,
        s.condition,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()) ||
      (status === "verify" ? !needs(s) : status && String(s.active) !== status)
    )
      return [];
    return [{ s, part, site }];
  });
  return (
    <section className="panel stack">
      <div className="between">
        <h2>Stock catalogue</h2>
        <div className="row">
          <Modal
            title="Import listings"
            label={
              <>
                <Upload />
                Import CSV
              </>
            }
            open={bulk}
          >
            <Imports data={data} />
          </Modal>
          <Modal
            title={data.demo ? "Add inventory" : "Add product"}
            style="btn primary"
            label={
              <>
                <Plus />
                {data.demo ? "Add inventory" : "Add product"}
              </>
            }
            open={add}
          >
            <AddProduct data={data}>
              <Listing data={data} />
            </AddProduct>
          </Modal>
        </div>
      </div>
      <div className="grid sm:grid-cols-[1fr_200px] gap-3">
        <input
          aria-label="Search inventory"
          placeholder="Search parts, codes or warehouses…"
          type="search"
          onChange={(e) => {
            search(e.target.value);
            go(0);
          }}
        />
        <select
          aria-label="Stock filter"
          value={status}
          onChange={(e) => {
            set(e.target.value);
            go(0);
          }}
        >
          <option value="">All listings</option>
          <option value="true">Published</option>
          <option value="false">Inactive</option>
          <option value="verify">Needs stock check</option>
        </select>
      </div>
      {!rows.length && (
        <p className="muted">
          No matching listings. Add stock or adjust the filters.
        </p>
      )}
      <div className="gridtable">
        <table>
          <thead>
            <tr>
              {[
                "Spare part",
                "Available",
                "Reserved",
                "On hand",
                "Unit price",
                "Status",
                "Actions",
              ].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(page * 10, page * 10 + 10).map(({ s, part, site }) => (
              <tr key={s.id}>
                <td>
                  <div className="row">
                    <CircleDot className="text-slate-500" />
                    <div>
                      <strong>{display(part)}</strong>
                      {part.declaration && (
                        <small>
                          {part.declaration === "supplier"
                            ? "Supplier declared"
                            : "Administrator reviewed"}{" "}
                          · Engineering validation required
                        </small>
                      )}
                      <small>
                        {part.manufacturer_number || part.code} · {site}
                      </small>
                      <small>{s.condition}</small>
                    </div>
                  </div>
                </td>
                <td data-label="Available">
                  <b>{s.on_hand - s.reserved}</b>
                </td>
                <td data-label="Reserved">{s.reserved}</td>
                <td data-label="On hand">{s.on_hand}</td>
                <td data-label="Unit price">{money(s.price, s.currency)}</td>
                <td data-label="Status">
                  <div>
                    <span
                      className={"pill " + (!s.active ? "bg-slate-100!" : "")}
                    >
                      {s.active ? "Published" : "Inactive"}
                    </span>
                    <small>
                      {s.last_confirmed_at ? (
                        <DateText value={s.last_confirmed_at} />
                      ) : (
                        "Never counted"
                      )}
                    </small>
                  </div>
                </td>
                <td data-label="Actions">
                  <button className="link" onClick={() => edit(s.id)}>
                    Manage
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.some((r) => needs(r.s)) && (
        <div className="note between">
          <div>
            <strong>Stock verification required</strong>
            <p>Confirm the remaining quantity before quoting.</p>
          </div>
          <button
            className="btn"
            onClick={() => edit(rows.find((r) => needs(r.s))!.s.id)}
          >
            Confirm stock
          </button>
        </div>
      )}
      {rows.length > 10 && (
        <div className="between">
          <button className="btn" disabled={!page} onClick={() => go(page - 1)}>
            Previous
          </button>
          Page {page + 1} of {Math.ceil(rows.length / 10)}
          <button
            className="btn"
            disabled={(page + 1) * 10 >= rows.length}
            onClick={() => go(page + 1)}
          >
            Next
          </button>
        </div>
      )}
      {selected && (
        <Manage key={id} data={data} s={selected} close={() => edit("")} />
      )}
    </section>
  );
}
function Manage({
  data,
  s,
  close,
}: {
  data: Data;
  s: Stock;
  close: () => void;
}) {
  return (
    <dialog
      aria-label="Manage stock"
      onClose={close}
      ref={(node) => {
        if (node && !node.open) node.showModal();
      }}
    >
      <div className="between">
        <h2>
          Manage stock ·{" "}
          {partLabel(data.parts?.find((p) => p.id === s.part_id))}
        </h2>
        <button className="btn" onClick={close}>
          Close
        </button>
      </div>
      <Form action="confirm" supplier>
        <input type="hidden" name="id" value={s.id} />
        <input type="hidden" name="on_hand" value={s.on_hand} />
        <label>
          <input type="checkbox" required />I counted {s.on_hand} units
        </label>
      </Form>
      <details className="my-5">
        <summary>Edit listing & publication</summary>
        <Listing data={data} s={s} />
      </details>
      {s.reserved === 0 && (
        <details>
          <summary>Remove listing</summary>
          <Form action="remove" supplier>
            <input type="hidden" name="id" value={s.id} />
            <label>
              <input type="checkbox" required />
              Permanently remove this listing
            </label>
          </Form>
        </details>
      )}
    </dialog>
  );
}
