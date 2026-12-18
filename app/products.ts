"use server";
import { z } from "zod";
import Papa from "papaparse";
import { parseRow, csvColumns } from "@/lib/products";
import { requireUser } from "@/lib/server";
import { isAdmin } from "@/lib/auth";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { Json } from "@/lib/database.types";
export async function saveProduct(previous: string, form: FormData) {
  const { client, user } = await requireUser(true);
  const input = Object.fromEntries(form);
  const parsed = z
    .object({
      action: z.enum([
        "draft",
        "submit",
        "correct",
        "resubmit",
        "stock",
        "list",
        "approve",
        "changes",
        "reject",
        "bulk",
        "business",
        "need",
        "clear",
      ]),
      id: z.guid().optional(),
      note: z.string().trim().max(500).optional(),
    })
    .safeParse(input);
  if (!parsed.success) return "Invalid action or review note.";
  const { action, id, note } = parsed.data;
  const review = ["approve", "changes", "reject"].includes(action);
  if (review && !isAdmin(user)) return "Administrator access required.";
  if (["changes", "reject"].includes(action) && !note)
    return "Explain the correction or rejection.";
  let payload: Json = parsed.data;
  try {
    if (action === "bulk") {
      if (!(input.csv instanceof File) || input.csv.size > 96000)
        return "Choose a CSV file under 96 KB.";
      const csv = await input.csv.text();
      const batch = Papa.parse<Record<string, string>>(csv, {
        header: true,
        skipEmptyLines: "greedy",
        delimiter: ",",
      });
      if (
        batch.errors.length ||
        batch.meta.fields?.join(",") !== csvColumns ||
        !batch.data.length ||
        batch.data.length > 50
      )
        return "Use the template with 1–50 rows.";
      payload = {
        action,
        rows: batch.data.map((row) =>
          parseRow(
            { ...row, location_id: input.location_id, currency: "EUR" },
            true,
          ),
        ),
      };
    } else if (["draft", "submit", "stock"].includes(action)) {
      payload = {
        action,
        id,
        dispute: input.dispute === "on",
        ...parseRow(input, action === "draft"),
      };
    }
  } catch (e) {
    return e instanceof z.ZodError
      ? "Check " +
          e.issues[0].path.join(" ") +
          ". Enter valid details and positive measurements."
      : "Invalid product details.";
  }
  const { error } = await client.rpc("products", { payload });
  if (error)
    return error.code === "23505"
      ? "Already exists. Check the catalogue or existing warehouse listing."
      : "Could not save. Refresh and check the review status, measurements and warehouse.";
  revalidatePath("/supplier/inventory");
  revalidatePath("/factory/recovery");
  revalidatePath("/admin");
  if (action === "business") redirect("/supplier?saved=1");
  if (action === "need" || action === "clear")
    redirect("/factory/recovery?tab=search&saved=1");
  redirect(
    review ? "/admin?saved=1" : "/supplier/inventory?tab=stock&saved=" + action,
  );
}
