"use client";
import { useEffect, useRef, useState } from "react";
import { money } from "@/lib/presentation";
import Image from "next/image";
import { Camera, Upload } from "lucide-react";
import type { Offer } from "@/lib/ranking";
import "leaflet/dist/leaflet.css";
export function MapView({
  offers,
  children,
}: {
  offers: (Offer & { code: string })[];
  children: React.ReactNode;
}) {
  const [map, toggle] = useState(false);
  const [failed, fail] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!map) return;
    let dead = false;
    let cleanup = () => {};
    import("leaflet")
      .then((L) => {
        if (dead || !ref.current) return;
        const view = L.map(ref.current, { scrollWheelZoom: false });
        cleanup = () => {
          view.remove();
        };
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        })
          .on("tileerror", () => fail(true))
          .addTo(view);
        const bounds = L.latLngBounds([]);
        for (const o of offers) {
          const point = L.latLng(o.latitude, o.longitude);
          bounds.extend(point);
          const text = document.createElement("p");
          text.textContent =
            (o.is_demo ? "Sample · " : "") +
            o.company +
            " · " +
            o.site +
            " · " +
            o.code +
            " · " +
            o.fulfilment_hours +
            " h" +
            " · " +
            o.available +
            " available units · " +
            money(o.price, o.currency) +
            " · Check technical status in list";
          L.circleMarker(point, {
            radius: 10,
            color: "#04776e",
            fillOpacity: 0.8,
          })
            .addTo(view)
            .bindPopup(text);
        }
        view.fitBounds(bounds, { padding: [30, 30], maxZoom: 13 });
      })
      .catch(() => fail(true));
    return () => {
      dead = true;
      cleanup();
    };
  }, [map, offers]);
  if (!offers.length) return <>{children}</>;
  return (
    <>
      <button
        type="button"
        className="btn justify-self-start"
        onClick={() => toggle(!map)}
      >
        {map ? "Show list" : "Show supplier map"}
      </button>
      {map ? (
        <>
          <p>Straight-line distance. No routing. Tiles from OpenStreetMap.</p>
          <div ref={ref} className="h-96 isolate rounded-lg" />
          {failed && <p>Map tiles unavailable. Switch to the list.</p>}
        </>
      ) : (
        children
      )}
    </>
  );
}
export function Photo({
  initial,
  scan,
  codes,
  apply,
}: {
  initial: string;
  scan: boolean;
  codes: string[];
  apply?: (value: string) => void;
}) {
  const [image, preview] = useState(""),
    [progress, update] = useState(0),
    [raw, read] = useState("");
  const browse = useRef<HTMLInputElement>(null),
    camera = useRef<HTMLInputElement>(null);

  useEffect(
    () => () => {
      if (image) URL.revokeObjectURL(image);
    },
    [image],
  );
  const [q, set] = useState(initial),
    [status, show] = useState(""),
    [draft, edit] = useState("");
  const busy = status.startsWith("Reading");
  async function identify(file: File) {
    if (busy) return;
    update(0);
    read("");
    preview("");
    edit("");
    show("Reading label locally…");
    try {
      if (
        !["image/jpeg", "image/png"].includes(file.type) ||
        file.size > 4000000
      )
        throw Error();
      const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
      const magic =
        file.type === "image/png"
          ? [137, 80, 78, 71, 13, 10, 26, 10]
          : [255, 216, 255];
      if (!magic.every((byte, i) => head[i] === byte)) throw Error();
      const bitmap = await createImageBitmap(file);
      const pixels = bitmap.width * bitmap.height;
      bitmap.close();
      if (pixels > 12000000) throw Error();
      const { createWorker } = await import("tesseract.js");
      preview(URL.createObjectURL(file));
      const worker = await createWorker("eng", 1, {
        workerPath: "/ocr/worker.min.js",
        corePath: "/ocr/tesseract-core-lstm.wasm.js",
        langPath: location.origin + "/ocr",
        logger: (m) => {
          if (m.status === "recognizing text")
            update(Math.round(m.progress * 100));
        },
      });
      try {
        const { data } = await worker.recognize(file);
        read(data.text.trim().slice(0, 500));
        edit(
          data.text
            .trim()
            .split(/\s+/)
            .find((v) => /\d/.test(v))
            ?.slice(0, 160) ?? data.text.trim().slice(0, 160),
        );
        show(
          data.text.trim()
            ? "Check manufacturer and number. Remove unrelated text."
            : "No readable text. Type manually.",
        );
      } finally {
        await worker.terminate();
      }
    } catch {
      show(
        "Unable to read image. Use a JPEG or PNG up to 4 MB and 12 MP, or type manually.",
      );
    }
  }
  function choose(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) void identify(file);
    e.target.value = "";
  }
  return (
    <div className="stack sm:col-span-2">
      <label>
        Part number or description
        <input
          placeholder="Search by code, dimensions or use"
          name="q"
          value={q}
          maxLength={160}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <div
        className={
          "rounded-lg p-3 border border-dashed " +
          (scan ? "border-teal-600 bg-teal-50" : "border-slate-300")
        }
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files[0];
          if (f) void identify(f);
        }}
      >
        <div className="row">
          <button
            disabled={busy}
            type="button"
            className="btn"
            onClick={() => browse.current?.click()}
          >
            <Upload />
            {image ? "Upload another image" : "Upload photo"}
          </button>
          <button
            disabled={busy}
            type="button"
            className="btn"
            onClick={() => camera.current?.click()}
          >
            <Camera />
            Camera
          </button>
          <small>Or drop a printed label here</small>
        </div>
        <input
          hidden
          ref={browse}
          aria-label="Label image"
          type="file"
          accept="image/jpeg,image/png"
          onChange={choose}
        />
        <input
          hidden
          ref={camera}
          aria-label="Camera image"
          type="file"
          capture="environment"
          accept="image/jpeg,image/png"
          onChange={choose}
        />
        {image && (
          <Image
            unoptimized
            width={320}
            height={110}
            className="mt-3 object-contain max-h-32"
            src={image}
            alt="Selected label"
          />
        )}
        {busy && (
          <progress
            max={100}
            value={progress}
            aria-label="Recognition progress"
          />
        )}
        <p role="status">{status}</p>
        {raw && (
          <div className="stack mt-3">
            <p>Extracted text · {raw}</p>
            <label>
              Extracted part number
              <input
                value={draft}
                maxLength={160}
                onChange={(e) => edit(e.target.value)}
              />
            </label>
            <p>
              Possible codes ·{" "}
              {codes
                .filter(
                  (c) =>
                    raw.toUpperCase().includes(c.toUpperCase()) ||
                    draft.toLowerCase().includes(c.toLowerCase()),
                )
                .join(", ") || "Review results after searching"}
            </p>
            <p>
              Confirm the text before searching. A label cannot establish
              suitability.
            </p>
            <button
              type="button"
              className="btn"
              onClick={() => (apply ? apply(draft.trim()) : set(draft.trim()))}
            >
              {apply
                ? "Use as manufacturer part number"
                : "Use extracted text for search"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
