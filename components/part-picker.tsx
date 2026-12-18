"use client";
import { useState } from "react";
import type { Part } from "@/lib/operations";
import { display, unit, partLabel } from "@/lib/presentation";
export function PartPicker({
  parts,
  locked,
  initial,
  specs = false,
}: {
  parts: Part[];
  locked?: string;
  initial?: string;
  specs?: boolean;
}) {
  const [filter, setFilter] = useState(""),
    [selected, select] = useState(locked ?? initial ?? "");
  const matches = parts.filter((p) =>
    locked
      ? p.id === locked
      : [p.code, display(p), p.manufacturer, p.manufacturer_number, p.category]
          .join(" ")
          .toLowerCase()
          .includes(filter.trim().toLowerCase()),
  );
  const part = matches.find((p) => p.id === selected);
  return (
    <div className="stack sm:col-span-2">
      {!locked && (
        <label>
          Filter catalogue
          <input
            type="search"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              select("");
            }}
            placeholder="Code, maker or name"
          />
        </label>
      )}
      <label>
        Catalogue part
        <select
          name="part_id"
          required
          value={part?.id ?? ""}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">
            {matches.length ? "Select a part" : "No matching parts"}
          </option>
          {matches.map((p) => (
            <option value={p.id} key={p.id}>
              {partLabel(p)}
            </option>
          ))}
        </select>
      </label>
      {part && (
        <div key={part.id} className="rounded-lg bg-slate-50 p-4 stack">
          <strong>
            {specs ? "Required specifications" : "Catalogue specifications"} ·{" "}
            {partLabel(part)}
          </strong>
          <div className="grid gap-3 sm:grid-cols-3">
            {Object.entries(part.specifications ?? {}).map(([key, v]) =>
              specs ? (
                <label key={key}>
                  {unit(key)}
                  {typeof v === "boolean" ? (
                    <select
                      data-spec={key}
                      data-kind="boolean"
                      defaultValue={String(v)}
                    >
                      <option value="true">Yes</option>
                      <option value="false">No</option>
                    </select>
                  ) : (
                    <input
                      data-spec={key}
                      min={
                        /_(mm|bar|v|a|kw|lpm)$|^microns$/.test(key)
                          ? 0.000001
                          : undefined
                      }
                      type={typeof v === "number" ? "number" : "text"}
                      step="any"
                      required
                      defaultValue={String(v)}
                    />
                  )}
                </label>
              ) : (
                <div key={key}>
                  {unit(key)} · <b>{String(v)}</b>
                </div>
              ),
            )}
          </div>
          {specs && (
            <p className="muted">
              Check these catalogue values against the machine. Engineering
              validation is required.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
