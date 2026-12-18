"use client";
import { useState, useEffect, useRef } from "react";
import { LocateFixed, MapPin } from "lucide-react";
import { mutate } from "@/app/operations";
import type { Data } from "@/lib/operations";
import "leaflet/dist/leaflet.css";
export function Locations({
  data,
  supplier,
}: {
  data: Pick<Data, "sites">;
  supplier: boolean;
}) {
  const [point, set] = useState(["", ""]),
    [message, notify] = useState("");
  const ref = useRef<HTMLDivElement>(null),
    view = useRef<import("leaflet").Map | null>(null),
    pin = useRef<import("leaflet").CircleMarker | null>(null);
  function move(lat: number, lng: number) {
    set([lat.toFixed(6), lng.toFixed(6)]);
    notify("");
  }
  useEffect(() => {
    let active = true;
    import("leaflet")
      .then((L) => {
        if (!ref.current || !active) return;
        const first = data.sites?.find((s) => s.latitude != null);
        const map = (view.current = L.map(ref.current, {
          scrollWheelZoom: false,
        }).setView(
          first ? [first.latitude!, first.longitude!] : [21, 15],
          first ? 10 : 2,
        ));
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        })
          .on("tileerror", () =>
            notify("Map tiles unavailable. Enter coordinates below."),
          )
          .addTo(map);
        for (const site of data.sites ?? []) {
          if (site.latitude === null || site.longitude === null) continue;
          const name = document.createElement("strong");
          name.textContent = site.name;
          L.circleMarker([site.latitude, site.longitude], {
            color: "#0b1728",
            radius: 7,
            fillOpacity: 0.8,
          })
            .addTo(map)
            .bindPopup(name);
        }
        pin.current = L.circleMarker([0, 0], {
          radius: 10,
          color: "#08766e",
          fillOpacity: 0.9,
        });
        map.on("click", (e) => move(e.latlng.lat, e.latlng.wrap().lng));
      })
      .catch(() => notify("Map unavailable. Use manual coordinates."));
    return () => {
      active = false;
      view.current?.remove();
      view.current = null;
    };
  }, [data.sites]);
  useEffect(() => {
    if (
      point.every(Boolean) &&
      view.current &&
      pin.current &&
      Math.abs(+point[0]) <= 90 &&
      Math.abs(+point[1]) <= 180
    ) {
      const coords: [number, number] = [+point[0], +point[1]];
      pin.current.setLatLng(coords).addTo(view.current);
      view.current.panTo(coords);
    }
  }, [point]);
  return (
    <>
      <h1>Locations</h1>
      <section className="panel stack">
        <h2>Saved locations ({data.sites?.length ?? 0})</h2>
        {data.sites?.map((l) => (
          <p className="row" key={l.id}>
            <MapPin size={16} />
            {l.name} · {l.latitude}, {l.longitude}
          </p>
        ))}
      </section>
      <form className="account panel" action={mutate}>
        <input type="hidden" name="action" value="site" />
        <input
          type="hidden"
          name="view"
          value={supplier ? "supplier" : "factory"}
        />
        <h2>Add location</h2>
        <label>
          Site name
          <input
            required
            name="name"
            maxLength={100}
            placeholder="Plant or warehouse name"
          />
        </label>
        <div className="between">
          <p>
            Select a point on the map or enter coordinates. Published listings
            share exact locations.
          </p>
          <button
            type="button"
            className="btn"
            onClick={() =>
              navigator.geolocation
                ? navigator.geolocation.getCurrentPosition(
                    (p) => {
                      move(p.coords.latitude, p.coords.longitude);
                      view.current?.setZoom(14);
                    },
                    () =>
                      notify("Location unavailable. Select the site manually."),
                    { timeout: 12000 },
                  )
                : notify("Use manual coordinates on this device.")
            }
          >
            <LocateFixed />
            Use current location
          </button>
        </div>
        <div ref={ref} className="h-64 isolate rounded-lg" />
        {message && <p className="note">{message}</p>}
        <div className="grid sm:grid-cols-2 gap-3">
          {["Latitude", "Longitude"].map((l, i) => (
            <label key={l}>
              {l}
              <input
                type="number"
                name={l.toLowerCase()}
                step="any"
                required
                min={i ? -180 : -90}
                max={i ? 180 : 90}
                value={point[i]}
                onChange={(e) =>
                  set(point.map((x, j) => (j === i ? e.target.value : x)))
                }
              />
            </label>
          ))}
        </div>
        <button className="btn primary">Save location</button>
      </form>
    </>
  );
}
