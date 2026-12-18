"use client";
import { useState } from "react";
import { preview, template } from "@/lib/csv";
import { importStock } from "@/app/operations";
import type { Data } from "@/lib/operations";
export function Importer({ data }: { data: Data }) {
  const [csv, set] = useState("");
  const batch = preview(csv, data);
  return (
    <details open>
      <summary>Bulk CSV import</summary>
      <form className="account mt-4" action={importStock}>
        <a
          className="underline"
          download="inventory.csv"
          href={
            "data:text/csv;charset=utf-8," + encodeURIComponent(template(data))
          }
        >
          Download sample template
        </a>
        <p>
          Up to 100 rows, EUR. Set active to on only to publish the listing and
          site coordinates. Use on or off for surplus.
        </p>
        <input
          type="file"
          accept=".csv"
          aria-label="Inventory CSV"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            set(
              f
                ? f.size > 100000
                  ? "File exceeds 100 KB"
                  : await f.text()
                : "",
            );
          }}
        />
        {csv && (
          <>
            <pre className="overflow-auto">{csv}</pre>
            <input type="hidden" name="csv" value={csv} />
            {batch.errors.map((error, i) => (
              <p key={i}>{error}</p>
            ))}
            <button
              className="bg-teal-300 p-3 disabled:opacity-40"
              disabled={!!batch.errors.length}
            >
              Import {batch.rows.length} listings together
            </button>
          </>
        )}
      </form>
    </details>
  );
}
