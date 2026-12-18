"use client";
import {
  startTransition,
  useState,
  useActionState,
  type ReactNode,
} from "react";
import { saveProduct } from "@/app/products";
import {
  categories,
  labels,
  csvColumns,
  type Category,
  type Submission,
} from "@/lib/products";
import type { Data } from "@/lib/operations";
import { unit } from "@/lib/presentation";
import { Photo } from "./discovery";
import { Modal } from "./common";
import { Locations } from "./locations";
import { Importer } from "./importer";
export function ProductAction({
  id,
  children,
}: {
  id?: string;
  children: ReactNode;
}) {
  const [error, submit, busy] = useActionState(saveProduct, "");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const input = new FormData(e.currentTarget, e.nativeEvent.submitter);
        startTransition(() => submit(input));
      }}
      className="stack"
    >
      {id && <input type="hidden" name="id" value={id} />}
      <fieldset disabled={busy} className="stack min-w-0">
        {children}
      </fieldset>
      {error && (
        <p role="alert" className="note">
          {error}
        </p>
      )}
      {busy && <p role="status">Saving…</p>}
    </form>
  );
}
function Warehouse({ data, value }: { data: Data; value?: string }) {
  return (
    <label>
      Warehouse
      <select required name="location_id" defaultValue={value}>
        {data.sites
          ?.filter((s) => s.latitude !== null)
          .map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
      </select>
    </label>
  );
}
export function Imports({ data }: { data: Data }) {
  if (!data.sites?.some((s) => s.latitude !== null))
    return <Locations data={data} supplier />;
  return (
    <div className="stack">
      {!data.demo && (
        <ProductAction>
          <h3>New product drafts</h3>
          <p>
            Import up to 50 products for one warehouse. Use EUR, new, used or
            refurbished condition and the category names below. Add
            specifications before validation.
          </p>
          <small>{Object.keys(categories).join(" · ")}</small>
          <a
            download="products.csv"
            className="link"
            href={"data:text/csv," + encodeURIComponent(csvColumns + "\n")}
          >
            Download product template
          </a>
          <Warehouse data={data} />
          <label>
            Products CSV
            <input type="file" accept=".csv" required name="csv" />
          </label>

          <button name="action" value="bulk" className="btn primary">
            Import drafts
          </button>
        </ProductAction>
      )}
      {!!data.parts?.length && <Importer data={data} />}
    </div>
  );
}
function Definition({
  data,
  row,
  number = "",
}: {
  data: Data;
  row?: Submission;
  number?: string;
}) {
  const p = row?.product,
    b = row?.stock;
  const [category, set] = useState<Category>(p?.category ?? "Bearings");
  const locked = row?.state === "pending" || row?.state === "approved";
  return (
    <ProductAction id={row?.id}>
      <h3>Product definition</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        {(
          [
            ["name", "Product name"],
            ["manufacturer", "Manufacturer"],
            ["number", "Manufacturer part number"],
            ["photo", "Product photo URL (optional)"],
            ["datasheet", "Datasheet URL (optional)"],
          ] as const
        ).map(([k, title]) => (
          <label key={k}>
            {title}
            <input
              name={k}
              readOnly={locked}
              type={k === "photo" || k === "datasheet" ? "url" : "text"}
              required={k !== "photo" && k !== "datasheet"}
              defaultValue={p?.[k] ?? (k === "number" ? number : "")}
            />
          </label>
        ))}
        <label>
          Category
          <select
            name="category"
            value={category}
            onChange={(e) => set(e.target.value as Category)}
          >
            {(locked ? [category] : Object.keys(categories)).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Description
        <textarea
          name="description"
          readOnly={locked}
          required
          defaultValue={p?.description}
        />
      </label>
      <h3>Technical specifications</h3>
      <p className="muted">
        Use the units shown. Automated checks and administrator review do not
        certify engineering suitability.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        {categories[category].map((k) => (
          <label key={k}>
            {k === "microns" ? "Filtration (µm)" : unit(k)}
            <input
              readOnly={locked}
              name={k}
              defaultValue={p?.specifications[k]}
              type={["material", "profile"].includes(k) ? "text" : "number"}
              step="any"
              min="0"
            />
          </label>
        ))}
      </div>
      <h3>Stock draft</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <Warehouse data={data} value={b?.location_id} />
        <label>
          Condition
          <select name="condition" defaultValue={b?.condition}>
            {["new", "used", "refurbished"].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Quantity
          <input
            name="on_hand"
            required
            type="number"
            min="0"
            defaultValue={b?.on_hand ?? 1}
          />
        </label>
        <label>
          Unit price
          <input
            name="price"
            type="number"
            required
            step=".01"
            min="0"
            defaultValue={b?.price}
          />
        </label>
        <label>
          Currency
          <select name="currency">
            <option>EUR</option>
          </select>
        </label>
        <label>
          Fulfilment hours
          <input
            name="fulfilment_hours"
            required
            type="number"
            min="1"
            max="8760"
            defaultValue={b?.fulfilment_hours ?? 1}
          />
        </label>
      </div>
      <label>
        <input type="checkbox" name="active" defaultChecked={b?.active} />{" "}
        Publish stock and exact site coordinates when eligible. Leave unchecked
        to create an inactive listing.
      </label>
      {!locked && (
        <label>
          <input type="checkbox" name="dispute" /> Flag disputed information for
          administrator review
        </label>
      )}
      <div className="row">
        {locked ? (
          <button name="action" value="stock" className="btn">
            Update stock draft
          </button>
        ) : (
          <>
            <button name="action" value="draft" className="btn">
              Save draft
            </button>
            <button name="action" value="submit" className="btn primary">
              Validate and save listing
            </button>
          </>
        )}
      </div>
    </ProductAction>
  );
}
export function AddProduct({
  data,
  children,
}: {
  data: Data;
  children: ReactNode;
}) {
  const [tab, set] = useState(
      data.parts?.length ? "Search catalogue" : "New product",
    ),
    [number, fill] = useState("");
  if (!data.sites?.some((s) => s.latitude !== null))
    return (
      <>
        <p>Start with your shop or warehouse, then return to Add product.</p>
        <Locations data={data} supplier />
      </>
    );
  if (data.demo) return children;
  return (
    <div className="stack">
      <div className="row">
        {["Search catalogue", "New product", "Scan label", "Import CSV"].map(
          (t) => (
            <button
              key={t}
              className={"btn " + (tab === t ? "primary" : "")}
              type="button"
              onClick={() => set(t)}
            >
              {t}
            </button>
          ),
        )}
      </div>
      {tab === "Search catalogue" ? (
        data.parts?.length ? (
          children
        ) : (
          <p>
            No catalogue products yet. Select New product to submit the first
            one.
          </p>
        )
      ) : tab === "Scan label" ? (
        <Photo
          codes={[]}
          initial=""
          scan
          apply={(value) => {
            fill(value);
            set("New product");
          }}
        />
      ) : tab === "Import CSV" ? (
        <Imports data={data} />
      ) : (
        <Definition data={data} number={number} />
      )}
    </div>
  );
}
export function Submissions({
  rows,
  data,
}: {
  rows: Submission[];
  data: Data;
}) {
  if (!rows.length) return null;
  return (
    <section className="panel stack">
      <h2>Product submissions</h2>
      {rows.map((r) => (
        <div className="between border-t border-slate-200 pt-3" key={r.id}>
          <div>
            <strong>
              {r.product.name} · {r.product.number}
            </strong>
            <p>
              {r.verification === "automatic"
                ? "Automated validation passed"
                : labels[r.state]}{" "}
              · {r.stock.on_hand} units{" "}
              {r.listed_at ? " · Listing created" : ""}
            </p>
            {r.state === "pending" && r.review_reason && (
              <p className="note">
                {r.review_reason} No inventory was published.
              </p>
            )}
            {r.note && <p>{r.note}</p>}
          </div>
          {!r.listed_at && r.state !== "rejected" && (
            <div className="row">
              <Modal
                title="Product details"
                label={
                  ["approved", "pending"].includes(r.state)
                    ? "Edit stock draft"
                    : "Edit submission"
                }
              >
                <Definition row={r} data={data} />
              </Modal>
              {r.state === "pending" && (
                <ProductAction id={r.id}>
                  <button
                    className="btn"
                    name="action"
                    value={r.review_reason ? "correct" : "resubmit"}
                  >
                    {r.review_reason
                      ? "Withdraw for correction"
                      : r.stock.active
                        ? "Validate and publish"
                        : "Validate inactive listing"}
                  </button>
                </ProductAction>
              )}
              {r.state === "approved" && (
                <ProductAction id={r.id}>
                  <button className="btn primary" name="action" value="list">
                    {r.stock.active
                      ? "Publish inventory"
                      : "Create inactive listing"}
                  </button>
                </ProductAction>
              )}
            </div>
          )}
        </div>
      ))}
    </section>
  );
}
