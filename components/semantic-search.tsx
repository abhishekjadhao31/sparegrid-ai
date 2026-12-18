"use client";
import { useEffect, useState } from "react";
import type { DocumentPart } from "@/lib/semantic";
type Result = {
  id: number;
  error?: boolean;
  results: [string, number][];
  dimensions: number;
  encoded: number;
  ms: number;
};
let worker: Worker | undefined,
  sequence = 0;
export function SemanticSearch({
  parts,
  labels,
  query,
  report,
  radius,
}: {
  parts: (DocumentPart & { is_demo: boolean })[];
  labels: Record<string, string>;
  query: string;
  report: string;
  radius: number;
}) {
  const [result, set] = useState<
    (Result & { parts: typeof parts; query: string }) | null
  >(null);
  useEffect(() => {
    const id = ++sequence;
    let current: Worker | undefined;
    function stop() {
      clearTimeout(timer);
      current?.removeEventListener("message", receive);
      current?.removeEventListener("error", fail);
    }
    function fail() {
      stop();
      if (worker === current) {
        worker?.terminate();
        worker = undefined;
      }
      set({
        parts,
        query,
        id,
        error: true,
        results: [],
        dimensions: 0,
        encoded: 0,
        ms: 0,
      });
    }
    function receive({ data }: MessageEvent<Result>) {
      if (data.id !== id) return;
      if (data.error) {
        fail();
        return;
      }
      stop();
      set({ ...data, parts, query });
    }
    const timer = setTimeout(fail, 45000);
    try {
      current = worker ??= new Worker(
        new URL("../lib/minilm.worker.ts", import.meta.url),
        { type: "module" },
      );
      current.addEventListener("message", receive);
      current.addEventListener("error", fail);
      current.postMessage({ id, parts, query });
    } catch {
      queueMicrotask(fail);
    }
    return stop;
  }, [parts, query]);
  if (!result || result.parts !== parts || result.query !== query)
    return (
      <p role="status">
        Finding related parts locally with MiniLM. Catalogue search is ready
        below.
      </p>
    );
  if (result.error)
    return (
      <p role="status">
        MiniLM unavailable. Exact, alias, fuzzy and specification search remain
        active.
      </p>
    );
  return (
    <aside className="panel grid gap-2" aria-label="Related catalogue entries">
      <strong>Related parts</strong>
      <p className="text-sm">
        Text similarity only. Select a code to check listings against the
        selected context.
      </p>
      {result.results.map(([id, similarity]) => {
        const p = parts.find((part) => part.id === id);
        return p ? (
          <a
            className="block py-2 border-t border-slate-100 text-teal-800"
            key={id}
            href={
              "?" +
              new URLSearchParams({
                tab: "search",
                report,
                q: p.code,
                radius: String(radius),
              })
            }
          >
            <b>{p.manufacturer_number || p.code}</b> ·{" "}
            {p.is_demo ? p.name.replace(/^demo /i, "") : p.name} ·
            <span className="block text-xs text-slate-600">
              {labels[id]?.replaceAll("_", " ") ?? "Review required"} · Text
              similarity {similarity.toFixed(3)}
            </span>
          </a>
        ) : null;
      })}
      <details>
        <summary>Search details</summary>
        <small>
          MiniLM · cosine similarity ·{result.dimensions} dimensions ·{" "}
          {Math.round(result.ms)} ms ·{" "}
          {result.encoded - Math.ceil(parts.length / 500)} new catalogue
          embeddings
        </small>
      </details>
    </aside>
  );
}
