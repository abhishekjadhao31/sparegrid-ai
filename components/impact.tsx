"use client";
import { useState } from "react";
import { estimate } from "@/lib/impact";
export function Impact({ rate }: { rate: number }) {
  const [values, set] = useState([String(rate), "", "", ""]);
  const result =
    values.every(Boolean) &&
    estimate(...(values.map(Number) as [number, number, number, number]));
  return (
    <section className="panel grid gap-4">
      <strong>Downtime estimates</strong>
      <div className="account md:grid-cols-4">
        {[
          "Cost €/hour",
          "Conventional hours",
          "Alternative hours",
          "Additional cost €",
        ].map((label, i) => (
          <label key={label}>
            {label}
            <input
              type="number"
              min="0"
              value={values[i]}
              onChange={(e) =>
                set(values.map((v, j) => (i === j ? e.target.value : v)))
              }
            />
          </label>
        ))}
      </div>
      {result ? (
        <output>
          Conventional €{result.conventional.toFixed(2)} · Alternative €
          {result.alternative.toFixed(2)} · Hours saved{" "}
          {result.saved.toFixed(2)} · Estimated net benefit €
          {result.net.toFixed(2)}
        </output>
      ) : (
        <p>Enter four non-negative assumptions.</p>
      )}
    </section>
  );
}
