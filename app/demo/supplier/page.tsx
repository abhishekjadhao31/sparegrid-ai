import { Dashboard } from "@/components/dashboard";
import { Chart } from "@/components/chart";
import { requests } from "@/lib/demo";
export const metadata = {
  title: "Sample supplier",
  robots: { index: false, follow: false },
};
export default function Supplier() {
  return (
    <Dashboard supplier>
      <div className="grid md:grid-cols-2 gap-5">
        <section className="panel">
          <h2 className="font-bold">Local requests</h2>
          {requests.map((r) => (
            <article
              className="border-t border-slate-200 mt-4 pt-4"
              key={r.part}
            >
              <strong>
                {r.part} × {r.quantity}
              </strong>
              <p>{r.factory}</p>
            </article>
          ))}
        </section>
        <Chart />
      </div>
    </Dashboard>
  );
}
