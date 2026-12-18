import type { Part } from "./operations";
export const model = "Xenova/all-MiniLM-L6-v2";
export const dimensions = 384;
export type DocumentPart = Pick<
  Part,
  | "id"
  | "code"
  | "name"
  | "category"
  | "manufacturer"
  | "manufacturer_number"
  | "specifications"
> & { description?: string | null };
type Provider = (
  texts: string[],
) => Promise<{ model: string; data: { index: number; embedding: number[] }[] }>;
export function cosine(a: number[], b: number[]) {
  if (!a.length || a.length !== b.length) throw Error("Shape mismatch");
  const dot = (x: number[], y: number[]) =>
    x.reduce((s, v, i) => s + v * y[i], 0);
  const score = dot(a, b) / Math.sqrt(dot(a, a) * dot(b, b));
  if (!Number.isFinite(score)) throw Error("Invalid vector");
  return Math.max(-1, Math.min(1, score));
}
export function description(p: DocumentPart) {
  return [
    p.name,
    p.category,
    p.manufacturer,
    p.code,
    p.manufacturer_number,
    JSON.stringify(p.specifications),
    p.description,
  ]
    .filter(Boolean)
    .join(" ")
    .slice(0, 500);
}
export async function semantic(
  query: string,
  parts: DocumentPart[],
  provider: Provider,
  cache = new Map<string, number[]>(),
) {
  try {
    if (!query.trim() || !parts.length || parts.length > 500) return null;
    const docs = parts.map(description);
    const missing = [...new Set(docs.filter((d) => !cache.has(d)))];
    const inputs = [query.slice(0, 160), ...missing];
    const vectors: number[][] = [];
    for (let start = 0; start < inputs.length; start += 8) {
      const batch = inputs.slice(start, start + 8);
      const result = await provider(batch);
      if (result.model !== model || result.data.length !== batch.length)
        return null;
      for (const [i, row] of result.data.entries()) {
        const v = row.embedding;
        if (
          row.index !== i ||
          v.length !== dimensions ||
          !v.every(Number.isFinite) ||
          !v.some((n) => n !== 0)
        )
          return null;
        vectors.push(v);
      }
    }
    missing.forEach((d, i) => cache.set(d, vectors[i + 1]));
    const scores = new Map(
      parts.map((p, i) => [p.id, cosine(vectors[0], cache.get(docs[i])!)]),
    );
    for (const key of cache.keys()) if (cache.size > 500) cache.delete(key);
    return scores;
  } catch {
    return null;
  }
}
