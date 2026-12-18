import { MapView, Photo } from "./discovery";
import { SemanticSearch } from "./semantic-search";
import { Impact } from "./impact";
import { requestStock } from "@/app/operations";
import { requireUser } from "@/lib/server";
import { relevance, retrieve, assess, classes, type Hit } from "@/lib/search";
import { score, distance, type Offer } from "@/lib/ranking";
import { type Data, type Report } from "@/lib/operations";
import { partLabel, money, url, unit } from "@/lib/presentation";
import { DateText } from "./common";
import Link from "next/link";
export async function Results({
  data,
  r,
  q,
  radius,
  params: f,
}: {
  data: Data;
  r?: Report;
  q: string;
  radius: number;
  params: Record<string, string | undefined>;
}) {
  const { client } = await requireUser();
  const parts = data.parts ?? [],
    sites = data.sites?.filter((l) => l.latitude != null) ?? [];
  const origin =
    sites.find((l) => l.id === (r?.location_id ?? f.site)) ?? sites[0];
  const source = r ? parts.find((p) => p.id === r.part_id) : parts[0];
  if (!source || (r && !origin))
    return <p role="alert">Check the selected part and location.</p>;
  const query =
    q.trim().slice(0, 160) || (r ? r.part_number || source.code : "");
  // The catalogue RPC requires a source in this partition. Browsing ignores source-specific mappings.
  const [catalogue, market] = await Promise.all([
    client.rpc("catalogue", { payload: { source: source.id, q: query } }),
    client.rpc("market", { payload: {} }),
  ]);
  if (catalogue.error || market.error)
    return <p role="alert">Discovery unavailable. Refresh to retry.</p>;
  const now = Date.parse(data.as_of),
    offers = (market.data ?? []) as unknown as Offer[],
    labels: Record<string, string> = {};
  const byId = new Map(parts.map((p) => [p.id, p]));
  const matches = ((catalogue.data ?? []) as unknown as Hit[])
    .flatMap((h) => {
      const p = byId.get(h.id);
      if (!p || (f.category && p.category_id !== f.category)) return [];
      const why = retrieve(p, h, query, r ? source.id : "");
      const check = r ? assess(p, h, source, r) : null;
      if (check) labels[p.id] = [check.label, ...check.conflicts].join(" · ");
      if (query && !why.length && !(r && h.evidence)) return [];
      return [{ p, h, why, check }];
    })
    .sort(relevance);
  const stockByPart = new Map<string, Offer[]>();
  for (const o of offers) {
    const group = stockByPart.get(o.part_id) ?? [];
    group.push(o);
    stockByPart.set(o.part_id, group);
  }
  const options = matches
    .flatMap((m, index) =>
      (stockByPart.get(m.p.id) ?? [])
        .filter(
          (o) =>
            o.available >= Math.max(r?.quantity ?? 1, Number(f.min) || 1) &&
            (!f.max || (o.currency === "EUR" && o.price <= Number(f.max))),
        )
        .map((o) => {
          const km = origin
            ? distance(
                { latitude: origin.latitude!, longitude: origin.longitude! },
                o,
              )
            : null;
          return {
            ...m,
            o,
            km,
            index,
            rank:
              r && km !== null && m.check
                ? score(o, r, km, radius, m.check.tier, now)
                : null,
          };
        })
        .filter((o) => o.km === null || o.km <= radius),
    )
    .sort(
      (a, b) =>
        (a.check?.tier ?? 0) - (b.check?.tier ?? 0) ||
        (f.sort === "distance"
          ? (a.km ?? 0) - (b.km ?? 0)
          : f.sort === "time"
            ? a.o.fulfilment_hours - b.o.fulfilment_hours
            : r
              ? (b.rank?.total ?? 0) - (a.rank?.total ?? 0)
              : a.index - b.index) ||
        a.o.id.localeCompare(b.o.id),
    );
  return (
    <>
      <form className="account panel sm:grid-cols-2">
        <input type="hidden" name="tab" value="search" />
        <Photo
          initial={
            parts.find((p) => p.code === query)?.manufacturer_number || query
          }
          scan={!!f.scan}
          codes={parts
            .flatMap((p) =>
              p.manufacturer_number
                ? [p.manufacturer_number, p.code]
                : [p.code],
            )
            .filter((code) => !/^SG-[a-f0-9]{8,}$/i.test(code))}
          key={query}
        />
        <label>
          Breakdown context
          <select name="report" defaultValue={r?.id ?? ""}>
            <option value="">Browse catalogue only</option>
            {data.reports
              ?.filter((b) => !b.resolved_at)
              .map((b) => (
                <option value={b.id} key={b.id}>
                  {b.machine} · {b.quantity} units ·{" "}
                  {partLabel(parts.find((p) => p.id === b.part_id))}
                </option>
              ))}
          </select>
        </label>
        <label>
          Sort listings
          <select name="sort" defaultValue={f.sort}>
            <option value="">Best match</option>
            <option value="distance">Distance</option>
            <option value="time">Fulfilment time</option>
          </select>
        </label>
        <details className="sm:col-span-2">
          <summary>
            Filters ·{" "}
            {origin ? radius + " km from " + origin.name : "All locations"}
          </summary>
          <div className="grid sm:grid-cols-3 gap-3 mt-3">
            <label>
              Location
              <select name="site" disabled={!!r} defaultValue={origin?.id}>
                {sites.map((l) => (
                  <option value={l.id} key={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Straight-line radius
              <select name="radius" defaultValue={radius}>
                {[25, 50, 100, 250].map((v) => (
                  <option key={v} value={v}>
                    {v} km
                  </option>
                ))}
              </select>
            </label>
            <label>
              Category
              <select name="category" defaultValue={f.category}>
                <option value="">All categories</option>
                {Array.from(
                  new Map(parts.map((p) => [p.category_id, p.category])),
                ).map(([id, name]) => (
                  <option value={id} key={id}>
                    {data.demo ? name.replace(/^demo /i, "") : name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Minimum units
              <input type="number" min="1" name="min" defaultValue={f.min} />
            </label>
            <label>
              Max unit price (€)
              <input
                name="max"
                type="number"
                min="0"
                step=".01"
                defaultValue={f.max}
              />
            </label>
          </div>
        </details>
        <button className="btn primary">Search nearby</button>
      </form>
      {r ? (
        <p className="muted">
          Checking {partLabel(source)} for {r.machine}. Ask an engineer to
          confirm suitability, even for exact matches. Fulfilment excludes
          transport.
        </p>
      ) : (
        <p className="muted">
          Supplier specifications require engineering validation. Select a
          breakdown and search again to check compatibility and request stock.
        </p>
      )}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(300px,1fr)] items-start">
        <div className="stack xl:col-start-2 xl:row-start-1">
          {q.trim() && (
            <SemanticSearch
              key={query}
              query={query}
              report={r?.id ?? ""}
              radius={radius}
              labels={labels}
              parts={parts.filter(
                (p) => !f.category || p.category_id === f.category,
              )}
            />
          )}
          <details open={!r} className="panel max-h-96 overflow-auto">
            <summary>Catalogue matches ({matches.length})</summary>
            {matches.map(({ p, check, why }) => (
              <div
                key={p.id}
                className="between py-3 border-b border-slate-100"
              >
                <div>
                  <strong>{partLabel(p)}</strong>
                  <p className="muted">
                    {check?.label} {check?.conflicts.join(", ")}{" "}
                    {check?.missing.join(", ")} {why.join(", ")}
                  </p>
                </div>
                {!r && (
                  <Link
                    className="link"
                    href={url(false, "new") + "&part=" + p.id}
                  >
                    Use in breakdown
                  </Link>
                )}
              </div>
            ))}
          </details>
        </div>
        <div className="stack xl:col-start-1 xl:row-start-1">
          {!options.length && (
            <p className="panel">
              No published listings match the stock and distance filters.
            </p>
          )}
          <MapView
            offers={options
              .filter((x) => !r || x.rank)
              .map((x) => ({ ...x.o, code: partLabel(x.p) }))}
          >
            {(r ? classes : ["Published listings"]).map(
              (title, i) =>
                options.some((x) => (x.check?.tier ?? 0) === i) && (
                  <section key={title} className="stack">
                    <h2>{title}</h2>
                    {options
                      .filter((x) => (x.check?.tier ?? 0) === i)
                      .map(({ p, h, o, why, km, check, rank }) => (
                        <article key={o.id} className="panel stack">
                          <div className="between">
                            <div>
                              <h3 className="text-xl">{partLabel(p)}</h3>
                              {p.declaration && (
                                <small>
                                  {p.declaration === "supplier"
                                    ? "Supplier declared · Automated validation passed"
                                    : "Administrator reviewed"}{" "}
                                  · Engineering validation required
                                </small>
                              )}
                              <p className="muted">
                                <strong className="text-slate-900">
                                  {o.company}
                                </strong>{" "}
                                · {o.site} ·{" "}
                                {km === null
                                  ? "Distance unavailable"
                                  : km.toFixed(1) + " km straight-line"}
                              </p>
                            </div>
                            <span className="pill">
                              {o.last_confirmed_at &&
                              now >= Date.parse(o.last_confirmed_at) &&
                              now - Date.parse(o.last_confirmed_at) < 86400000
                                ? "Stock confirmed"
                                : "Stock verification required"}
                            </span>
                          </div>
                          <div className="row">
                            <b>{o.available} available</b>
                            <b className="text-lg text-teal-800">
                              {money(o.price, o.currency)} each
                            </b>
                            <span>
                              {o.condition} {o.surplus && "· surplus"} ·{" "}
                              {o.fulfilment_hours} h fulfilment
                            </span>
                            {rank && (
                              <span className="pill">
                                Recovery score {rank.total.toFixed(1)} / 100
                              </span>
                            )}
                          </div>
                          {!r && (
                            <div className="stack">
                              <Link
                                className="btn primary justify-self-start"
                                href={url(false, "new") + "&part=" + p.id}
                              >
                                Request spare part
                              </Link>
                              <p className="muted">
                                Report the breakdown and confirm the required
                                specifications. Check suitability for your
                                machine before reserving stock.
                              </p>
                            </div>
                          )}
                          {r && !rank && (
                            <p className="muted">
                              Review the match details and breakdown
                              requirements. Only eligible listings can be
                              requested.
                            </p>
                          )}
                          <details>
                            <summary className="btn">View details</summary>
                            <h4 className="mt-3 font-bold">Why this match</h4>
                            <p>
                              {Object.entries(p.specifications ?? {})
                                .map(([key, value]) => unit(key) + " " + value)
                                .join(" · ")}
                            </p>
                            {p.description && <p>{p.description}</p>}
                            <p>
                              {p.manufacturer} {p.manufacturer_number} ·{" "}
                              {why.join(", ")}
                            </p>
                            <p>
                              Last count{" "}
                              {o.last_confirmed_at ? (
                                <DateText value={o.last_confirmed_at} />
                              ) : (
                                "unconfirmed"
                              )}{" "}
                              · Updated <DateText value={o.updated_at} />
                            </p>
                            {check && (
                              <>
                                <p>Matched {check.matched.join(", ")}</p>
                                {check.conflicts.length > 0 && (
                                  <p>
                                    Conflicts · {check.conflicts.join(", ")}
                                  </p>
                                )}
                                {check.missing.length > 0 && (
                                  <p>Unknown · {check.missing.join(", ")}</p>
                                )}
                                {h.evidence && (
                                  <p>Review record · {h.evidence}</p>
                                )}
                              </>
                            )}
                            {rank ? (
                              <p>
                                Recovery priority points, independent of
                                compatibility.{" "}
                                {rank.points.deadline
                                  ? "Within deadline before transit"
                                  : "May miss deadline"}{" "}
                                ·{" "}
                                {Object.entries(rank.points)
                                  .map(([k, v]) => k + " +" + v.toFixed(1))
                                  .join(" · ")}
                              </p>
                            ) : (
                              <p>
                                Unranked. A suitable part and open report with
                                future deadline are required.
                              </p>
                            )}
                          </details>
                          {rank && r && (
                            <form className="account" action={requestStock}>
                              <input type="hidden" name="report" value={r.id} />
                              <input
                                type="hidden"
                                name="listing"
                                value={o.id}
                              />
                              <label>
                                Optional message
                                <input name="message" maxLength={500} />
                              </label>
                              <p className="muted">
                                Request {r.quantity} · {r.urgency} · due{" "}
                                <DateText value={r.deadline!} />. The supplier
                                sees the description and message. No stock is
                                held yet.
                              </p>
                              <button className="btn primary">
                                Request availability
                              </button>
                            </form>
                          )}
                        </article>
                      ))}
                  </section>
                ),
            )}
          </MapView>
        </div>
      </div>
      {r && (
        <details>
          <summary>Estimate downtime costs</summary>
          <Impact rate={r.hourly_cost ?? 0} />
        </details>
      )}
    </>
  );
}
