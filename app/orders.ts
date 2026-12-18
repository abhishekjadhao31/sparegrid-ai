"use server";
import { requireUser } from "@/lib/server";
import { change, orderError } from "@/lib/orders";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
export async function updateOrder(form: FormData) {
  const { client } = await requireUser(true);
  const path =
    form.get("view") === "supplier"
      ? "/supplier/inventory"
      : "/factory/recovery";
  const parsed = change.safeParse(Object.fromEntries(form));
  if (!parsed.success) redirect(path + "?tab=orders&orderError=invalid");
  const { data, error } = await client.rpc("orders", { payload: parsed.data });
  const fault = error
    ? orderError(error.code ?? "", error.message)
    : data === "quote_expired" || data === "expired"
      ? data
      : null;
  revalidatePath("/supplier/inventory");
  revalidatePath("/factory/recovery");
  const target =
    "request" in parsed.data
      ? "orders&id=" + parsed.data.request
      : parsed.data.action === "sweep"
        ? "orders"
        : "notifications";
  redirect(
    path +
      "?tab=" +
      target +
      (fault ? "&orderError=" + fault : "&updated=" + parsed.data.action),
  );
}
