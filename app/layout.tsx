import "./globals.css";
import Link from "next/link";
import { Hexagon } from "lucide-react";
export const metadata = {
  title: "SpareGrid AI | Industrial parts network",
  description: "Explore local industrial spare parts and repair leads.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="bg-navy text-white border-b border-white/10">
          <div className="wrap flex flex-wrap items-center justify-between gap-4 py-5">
            <Link
              href="/"
              className="flex items-center gap-2 text-xl font-bold tracking-tight"
            >
              <Hexagon className="text-teal-300" strokeWidth={4} />
              SpareGrid <span className="text-teal-300">AI</span>
            </Link>
            <nav className="flex items-center gap-5 text-sm">
              <Link href="/factory">Factory</Link>
              <Link href="/supplier">Supplier</Link>
              <span className="label text-amber-300 border rounded px-2 py-1">
                Demo
              </span>
            </nav>
          </div>
        </header>
        {children}
        <footer className="wrap flex justify-between flex-wrap gap-3 py-8 text-sm text-slate-600">
          <span>Team Vortex · Junction 2027</span>
          <span>
            Demo data only. Industrial compatibility requires engineering
            validation.
          </span>
        </footer>
      </body>
    </html>
  );
}
