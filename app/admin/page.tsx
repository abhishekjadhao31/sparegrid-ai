import type { Review } from "@/lib/products";
import { labels } from "@/lib/products";
import { unit } from "@/lib/presentation";
import { ProductAction } from "@/components/products";
import { Brand } from "@/components/common";
import { requireUser } from "@/lib/server";
import { isAdmin } from "@/lib/auth";
import { redirect } from "next/navigation";
import { SignOut } from "@/components/account";
export const metadata = {
  title: "Catalogue review",
  robots: { index: false, follow: false },
};
export default async function Admin() {
  const { user, client } = await requireUser();
  if (!isAdmin(user)) redirect("/factory?message=denied");
  const { data, error } = await client.rpc("products", {
    payload: { action: "queue" },
  });
  const rows = (data ?? []) as unknown as Review[];
  return (
    <>
      <div className="bg-navy py-5">
        <div className="wrap">
          <Brand />
        </div>
      </div>
      <main className="wrap py-12">
        <h1 className="text-3xl font-bold mb-6">Administration</h1>
        <section className="stack mb-6">
          <h2>
            Catalogue exceptions ·{" "}
            {rows.filter((r) => r.state === "pending").length} pending
          </h2>
          {error && (
            <p role="alert">
              Review unavailable. Check administrator access and migration 0011.
            </p>
          )}
          {rows.map(
            ({
              id,
              company,
              business: rBusiness,
              product: p,
              state,
              duplicate,
              reason,
              blocked,
              history,
            }) => (
              <article className="panel stack break-words" key={id}>
                <div className="between">
                  <h2>
                    {p.name} · {p.number}
                  </h2>
                  <span className="pill">{labels[state]}</span>
                </div>
                <p>
                  {company} · {p.manufacturer} · {p.category}
                </p>
                {rBusiness && <p>Business information · {rBusiness}</p>}
                <p>{p.description}</p>
                <div className="row">
                  {Object.entries(p.specifications).map(([k, v]) => (
                    <span className="pill" key={k}>
                      {unit(k)} {v}
                    </span>
                  ))}
                </div>
                <div className="row">
                  {[p.photo, p.datasheet].map((v, i) =>
                    v && /^https:\/\//.test(v) ? (
                      <a
                        className="link"
                        key={i}
                        href={v}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {i ? "Manufacturer datasheet" : "Product photo"} ↗
                      </a>
                    ) : null,
                  )}
                </div>
                {state === "pending" && reason && (
                  <p className="note">{reason}</p>
                )}
                {state === "pending" && (
                  <>
                    <p className="note">
                      {duplicate
                        ? "Existing catalogue entry " +
                          duplicate +
                          ". Verify the discrepancy and request corrections. Shared specifications cannot be overwritten."
                        : "No manufacturer and number duplicate. Approval permits listing and does not certify compatibility."}
                    </p>
                    <ProductAction id={id}>
                      <label>
                        Review note
                        <input name="note" maxLength={500} />
                      </label>
                      <div className="row">
                        <button
                          disabled={!!duplicate || blocked}
                          className="btn primary"
                          name="action"
                          value="approve"
                        >
                          Approve product
                        </button>
                        <button className="btn" name="action" value="changes">
                          Request corrections
                        </button>
                        <button className="btn" name="action" value="reject">
                          Reject product
                        </button>
                      </div>
                    </ProductAction>
                  </>
                )}
                <details>
                  <summary>Review history and audit records</summary>
                  {history.map((h, i) => (
                    <p key={i}>
                      {h.time} · {h.event} · {h.actor} · {h.note}
                    </p>
                  ))}
                </details>
              </article>
            ),
          )}
        </section>
        <SignOut />
      </main>
    </>
  );
}
