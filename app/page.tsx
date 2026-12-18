import Link from "next/link";
import {
  Search,
  ArrowRight,
  ShieldCheck,
  MapPin,
  ScanLine,
  Factory,
  Warehouse,
  CheckCircle2,
  LockKeyhole,
} from "lucide-react";
import { Bearing } from "@/components/bearing";
import { PublicNav, signedIn } from "@/components/public";
import { Brand } from "@/components/common";
export default async function Home() {
  const signed = await signedIn();
  return (
    <>
      <PublicNav />
      <main>
        <section className="hero">
          <div className="wrap">
            <div className="grid items-center lg:grid-cols-[1.06fr_1fr] gap-10 lg:gap-16 py-12 lg:py-20">
              <div>
                <p className="label text-teal-300 mb-5">
                  Intelligent industrial recovery
                </p>
                <h1>
                  Keep industry
                  <br />
                  <span className="text-teal-300">moving.</span>
                </h1>
                <p className="mt-6 mb-8 max-w-lg text-lg text-slate-200 leading-relaxed">
                  Find the right spare part, connect with nearby suppliers and
                  recover faster from industrial breakdowns.
                </p>
                <div className="row">
                  <Link
                    className="btn primary"
                    href={
                      signed ? "/factory/recovery?tab=search" : "/demo/factory"
                    }
                  >
                    Find spare parts <ArrowRight />
                  </Link>
                  <Link
                    className="btn ghost"
                    href={signed ? "/supplier" : "/register"}
                  >
                    Become a supplier
                  </Link>
                </div>
              </div>
              <div className="preview">
                <div className="between bg-slate-200 px-5 py-3 text-xs text-slate-600">
                  <span className="tracking-widest text-slate-400">● ● ●</span>
                  Sample workspace
                </div>
                <div className="p-4 sm:p-6 stack">
                  <h2>Intelligent part recovery</h2>
                  <div className="row bg-white border border-slate-200 p-3 rounded-lg text-slate-600">
                    <Search size={17} />
                    <span className="flex-1">
                      Sealed bearing with 25 mm bore
                    </span>
                    <ScanLine size={19} />
                  </div>
                  <div className="panel stack">
                    <div className="between">
                      <div className="row">
                        <Bearing />
                        <div>
                          <h3>Sealed bearing</h3>
                          <p className="muted">LAB-B25</p>
                        </div>
                      </div>
                      <span className="pill">
                        <CheckCircle2 size={14} />
                        Exact match
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-4">
                      {[
                        ["Stock", "5 units"],
                        ["Distance", "13.6 km"],
                        ["Recovery score", "91.4"],
                      ].map(([l, v]) => (
                        <div key={l}>
                          <small className="text-slate-600">{l}</small>
                          <strong className="block text-lg sm:text-2xl text-teal-700 mt-1">
                            {v}
                          </strong>
                        </div>
                      ))}
                    </div>
                  </div>
                  <Link href="/demo/factory" className="btn primary">
                    Explore sample workspace <ArrowRight />
                  </Link>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 py-8 border-t border-white/15">
              {(
                [
                  [ScanLine, "AI-powered discovery"],
                  [ShieldCheck, "Technical validation"],
                  [MapPin, "Hyperlocal sourcing"],
                  [LockKeyhole, "Secure reservations"],
                ] as const
              ).map(([I, t]) => (
                <div className="flex items-center gap-3" key={t}>
                  <I size={20} className="text-teal-300" />
                  {t}
                </div>
              ))}
            </div>
          </div>
        </section>
        <section
          className="wrap py-16 grid gap-6 md:grid-cols-2"
          id="solutions"
        >
          {(
            [
              [
                Factory,
                "For factories",
                "Report a failure, scan a part label and compare nearby stock against your machine requirements.",
                "Factory workspace",
                "factory",
              ],
              [
                Warehouse,
                "For suppliers",
                "Publish inventory, quote confirmed stock and coordinate handover with maintenance teams.",
                "Supplier workspace",
                "supplier",
              ],
            ] as const
          ).map(([Icon, title, body, cta, path]) => (
            <div key={title} className="panel stack sm:p-8">
              <Icon size={29} className="text-teal-700" />
              <h2 className="text-2xl">{title}</h2>
              <p className="muted">{body}</p>
              <Link href={(signed ? "/" : "/demo/") + path} className="link">
                {cta} →
              </Link>
            </div>
          ))}
        </section>
        <section className="bg-white" id="workflow">
          <div className="wrap py-16">
            <h2 className="text-3xl">How it works</h2>
            <div className="grid sm:grid-cols-3 gap-8 mt-8">
              {[
                "Search by part number, label or description. AI suggests related catalogue entries.",
                "Compare specifications, distance and timing. Confirm application suitability with an engineer.",
                "Accept a quotation to reserve stock. Track dispatch, confirm receipt and record recovery.",
              ].map((t, i) => (
                <div className="stack" key={t}>
                  <strong className="text-teal-700">
                    0{i + 1} / {["Discover", "Validate", "Recover"][i]}
                  </strong>
                  <p>{t}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>
      <footer className="bg-navy text-white">
        <div className="wrap between py-8">
          <Brand />
          <span className="text-slate-300">
            Industrial spare parts recovery network
          </span>
        </div>
      </footer>
    </>
  );
}
