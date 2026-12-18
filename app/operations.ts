"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/server";
import { operation } from "@/lib/operations";
import { redirect } from "next/navigation";
export async function mutate(form: FormData) {
  const { client } = await requireUser(true);
  const path =
    form.get("view") === "supplier"
      ? "/supplier/inventory"
      : "/factory/recovery";
  const section =
    form.get("action") === "site"
      ? "locations"
      : form.get("action") === "report"
        ? "breakdowns"
        : "stock";
  const parsed = operation.safeParse(Object.fromEntries(form));
  if (!parsed.success) redirect(path + "?tab=" + section + "&error=fields");
  const { data: id, error } = await client.rpc("operations", {
    payload: parsed.data,
  });
  revalidatePath(path);
  redirect(
    path +
      "?tab=" +
      (section === "breakdowns" && !error ? "report&id=" + id : section) +
      (error ? "&error=save" : "&saved=1"),
  );
}
import { z } from "zod";
export async function requestStock(form: FormData) {
  const { client } = await requireUser(true);
  const data = z
    .object({
      report: z.guid(),
      listing: z.guid(),
      message: z.string().trim().max(500),
    })
    .safeParse(Object.fromEntries(form));
  if (!data.success) redirect("/factory/recovery?error=fields");
  const { data: id, error } = await client.rpc("availability", {
    payload: { action: "send", ...data.data },
  });
  redirect(
    "/factory/recovery?" +
      (error
        ? "report=" + data.data.report + "&error=stock"
        : "tab=orders&id=" + id + "&saved=1"),
  );
}
import { preview } from "@/lib/csv";
import type { Data } from "@/lib/operations";
export async function importStock(form: FormData) {
  const { client } = await requireUser(true);
  const csv = form.get("csv");
  const path = "/supplier/inventory";
  if (typeof csv !== "string" || csv.length > 100000)
    redirect(path + "?error=csv");
  const { data, error } = await client.rpc("operations", {
    payload: { action: "read" },
  });
  if (error) redirect(path + "?error=csv");
  const batch = preview(csv, data as unknown as Data);
  if (batch.errors.length) redirect(path + "?error=csv");
  const result = await client.rpc("import_stock", { payload: batch.rows });
  revalidatePath(path);
  redirect(path + (result.error ? "?error=csv" : "?saved=1"));
}
