import { freshness, type Report, type Stock } from "./operations";
type Point = { latitude: number; longitude: number };
export type Offer = Point &
  Pick<
    Stock,
    | "id"
    | "part_id"
    | "condition"
    | "price"
    | "currency"
    | "surplus"
    | "updated_at"
    | "last_confirmed_at"
    | "is_demo"
  > & {
    available: number;
    company: string;
    site: string;
    fulfilment_hours: number;
  };
export function distance(a: Point, b: Point) {
  const rad = Math.PI / 180;
  return (
    12742 *
    Math.asin(
      Math.sqrt(
        Math.min(
          1,
          Math.sin(((a.latitude - b.latitude) * rad) / 2) ** 2 +
            Math.cos(a.latitude * rad) *
              Math.cos(b.latitude * rad) *
              Math.sin(((a.longitude - b.longitude) * rad) / 2) ** 2,
        ),
      ),
    )
  );
}
export const weights = {
  quantity: 10,
  distance: 20,
  deadline: 15,
  time: 10,
  freshness: 10,
  price: 10,
  urgency: 10,
};
export function score(
  o: Offer,
  r: Report,
  km: number,
  radius: number,
  tier: number,
  now: number,
  w = weights,
) {
  if (
    km > radius ||
    o.available < (r.quantity ?? 1) ||
    tier > 1 ||
    !r.deadline ||
    Date.parse(r.deadline) <= now
  )
    return null;
  const hours = o.fulfilment_hours;
  const urgency =
    r.urgency === "critical" ? 1 : r.urgency === "urgent" ? 0.6 : 0.2;
  const points = {
    technical: tier === 0 ? 25 : 20,
    quantity: w.quantity,
    distance: w.distance * (1 - km / radius),
    deadline: now + hours * 3600000 <= Date.parse(r.deadline) ? w.deadline : 0,
    time: w.time / (1 + hours / 24),
    freshness: freshness(o, now).startsWith("Recently") ? w.freshness : 0,
    price: o.currency === "EUR" ? w.price / (1 + o.price / 100) : 0,
    urgency: (w.urgency * urgency) / (1 + hours / 8),
  };
  return { points, total: Object.values(points).reduce((a, b) => a + b, 0) };
}
