import Link from "next/link";
import { ArrowRight, Search, MapPin, ClipboardCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Bearing } from "@/components/bearing";
export default function Home() {
  return (
    <main>
      <section className="bg-navy text-white">
        <div className="wrap grid lg:grid-cols-[1.25fr_1fr] gap-12 items-center py-14 lg:py-20">
          <div>
            <p className="label text-teal-300">
              Industrial spare parts network
            </p>
            <h1 className="mt-6 text-5xl sm:text-7xl font-bold tracking-tight">
              Find spare parts.
              <br />
              <span className="text-teal-300">Closer to home.</span>
            </h1>
            <p className="my-7 text-lg text-slate-300 max-w-md">
              When a line stops, check nearby factories, dealers and repair
              workshops for parts and repair options.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button asChild>
                <Link href="/factory">
                  Find a part <ArrowRight size={17} />
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/supplier">View supplier requests</Link>
              </Button>
            </div>
          </div>
          <Bearing />
        </div>
      </section>
      <section className="wrap py-12">
        <h2 className="text-3xl font-bold tracking-tight">
          How recovery works
        </h2>
        <div className="grid md:grid-cols-3 gap-5 mt-6">
          {(
            [
              [
                Search,
                "Identify the part",
                "Search by part number or component name.",
              ],
              [
                MapPin,
                "Compare local leads",
                "Check distance and whether a source offers stock or repair.",
              ],
              [
                ClipboardCheck,
                "Validate the fit",
                "Have an engineer confirm specifications before use.",
              ],
            ] as const
          ).map(([Icon, title, copy]) => (
            <article key={title} className="panel">
              <Icon className="text-teal-700" />
              <h3 className="font-bold text-lg mt-4">{title}</h3>
              <p className="mt-2 text-slate-600">{copy}</p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
