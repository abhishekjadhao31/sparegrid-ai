"use client";
import { useState, useRef, useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  LayoutDashboard,
  Search,
  Wrench,
  ArrowLeftRight,
  MapPin,
  Bell,
  ChartNoAxesCombined,
  Settings,
  Boxes,
  FileText,
  PackageCheck,
  Truck,
  PanelLeft,
  Menu,
  X,
  ChevronDown,
  ChevronRight,
  Building2,
} from "lucide-react";
import { Brand } from "./common";
import { url } from "@/lib/presentation";
import { logout } from "@/app/actions";
const items = [
  ["overview", "Overview", LayoutDashboard],
  ["search", "Find spare parts", Search],
  ["breakdowns", "Breakdowns", Wrench],
  ["stock", "My inventory", Boxes],
  ["orders", "Requests & orders", ArrowLeftRight],
  ["quotes", "Quotations", FileText],
  ["holds", "Reservations", PackageCheck],
  ["dispatch", "Fulfilment", Truck],
  ["locations", "Locations", MapPin],
  ["notifications", "Notifications", Bell],
  ["analytics", "Analytics", ChartNoAxesCombined],
  ["settings", "Settings", Settings],
] as const;
export function Shell({
  supplier,
  tab,
  name,
  email,
  sample,
  unread,
  admin,
  inbox,
  children,
}: {
  supplier: boolean;
  tab: string;
  name: string;
  email: string;
  sample: boolean;
  unread: number;
  admin: boolean;
  inbox: React.ReactNode;
  children: React.ReactNode;
}) {
  const [mini, collapse] = useState(false),
    [pop, show] = useState(""),
    [term, filter] = useState("");
  const drawer = useRef<HTMLDialogElement>(null);
  const pathname = usePathname(),
    params = useSearchParams();
  useEffect(() => {
    function close(e: Event) {
      if (
        e instanceof KeyboardEvent
          ? e.key === "Escape"
          : !(e.target as Element)?.closest("[data-popup]")
      )
        show("");
    }
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  useEffect(() => {
    drawer.current?.close();
    const id = setTimeout(() => show(""), 0);
    return () => clearTimeout(id);
  }, [pathname, params]);
  const mode = supplier ? "Supplier" : "Factory";
  const links = items
    .filter(
      ([key]) =>
        !(
          supplier
            ? ["search", "breakdowns"]
            : ["stock", "quotes", "holds", "dispatch"]
        ).includes(key),
    )
    .map(([key, label, Icon]) => ({
      key,
      label: key === "orders" && supplier ? "Incoming requests" : label,
      Icon,
    }));
  const active = tab === "new" || tab === "report" ? "breakdowns" : tab;
  const title = links.find((i) => i.key === active)?.label;
  const avatar = <span className="avatar">{email[0]?.toUpperCase()}</span>;
  const toggle = (s: string) => show(pop === s ? "" : s);
  const nav = (
    <aside className="side">
      <div className="between">
        <Brand />
        <button
          className="icon lg:hidden!"
          aria-label="Close navigation"
          onClick={() => drawer.current?.close()}
        >
          <X />
        </button>
      </div>
      <p className="label ml-3 text-slate-400">{mode} workspace</p>
      <nav aria-label="Workspace">
        {links.map(({ key, label, Icon }) => (
          <Link
            aria-current={key === active ? "page" : undefined}
            title={label}
            aria-label={label}
            href={url(supplier, key)}
            key={key}
            onClick={() => drawer.current?.close()}
          >
            <Icon />
            <span>{label}</span>
          </Link>
        ))}
        {admin && (
          <Link href="/admin">
            <Building2 />
            <span>Administration</span>
          </Link>
        )}
      </nav>
      <Link className="identity" href={url(supplier, "settings")}>
        {avatar}
        <span className="truncate text-white">
          {name}
          <small>{mode} workspace</small>
        </span>
      </Link>
    </aside>
  );
  return (
    <div className={"frame " + (mini ? "mini" : "")}>
      {nav}
      <dialog
        className="m-0! p-0! w-72! h-dvh! max-h-none! rounded-none! bg-navy!"
        ref={drawer}
        aria-label="Mobile navigation"
      >
        {nav}
      </dialog>
      <div>
        <header className="top">
          <button
            aria-label="Open navigation"
            className="icon lg:hidden!"
            onClick={() => drawer.current?.showModal()}
          >
            <Menu />
          </button>
          <button
            aria-label="Toggle sidebar"
            aria-expanded={!mini}
            className="icon hidden! lg:grid!"
            onClick={() => collapse(!mini)}
          >
            <PanelLeft />
          </button>
          <div className="relative" data-popup="">
            <button
              className="row gap-1! font-semibold"
              aria-expanded={pop === "switch"}
              onClick={() => toggle("switch")}
            >
              {mode}
              <ChevronDown />
            </button>
            {pop === "switch" && (
              <div className="pop left-0! max-sm:left-3! p-3! w-52!">
                <Link
                  className="link block p-2"
                  href={url(!supplier, "overview")}
                >
                  Switch to {supplier ? "factory" : "supplier"}
                </Link>
              </div>
            )}
          </div>
          <span className="hidden md:flex items-center gap-2 muted">
            <ChevronRight />
            {title}
          </span>
          <div className="ml-auto relative" data-popup="">
            <button
              className="btn max-md:hidden! bg-slate-50! text-slate-500! border-slate-100! md:w-44 xl:w-60 justify-start!"
              onClick={() => toggle("search")}
            >
              <Search />
              Find a page
            </button>
            <button
              className="icon md:hidden!"
              aria-label="Find a page"
              onClick={() => toggle("search")}
            >
              <Search />
            </button>
            {pop === "search" && (
              <div className="pop stack">
                <input
                  autoFocus
                  aria-label="Search navigation"
                  placeholder="Search workspace"
                  value={term}
                  onChange={(e) => filter(e.target.value)}
                />
                {links
                  .filter((i) =>
                    i.label.toLowerCase().includes(term.toLowerCase()),
                  )
                  .map((i) => (
                    <Link
                      className="link"
                      key={i.key}
                      href={url(supplier, i.key)}
                    >
                      {i.label}
                    </Link>
                  ))}
                {!links.some((i) =>
                  i.label.toLowerCase().includes(term.toLowerCase()),
                ) && "No matching pages."}
              </div>
            )}
          </div>
          <div className="relative" data-popup="">
            <button
              aria-label={"Notifications · " + unread + " unread"}
              className="icon relative"
              aria-expanded={pop === "bell"}
              onClick={() => toggle("bell")}
            >
              <Bell />
              {unread > 0 && (
                <span className="absolute -top-1 -right-1 bg-teal-700 text-white text-xs rounded-full px-1.5">
                  {unread}
                </span>
              )}
            </button>
            {pop === "bell" && (
              <div className="pop stack">
                {inbox}
                <Link className="link" href={url(supplier, "notifications")}>
                  View all notifications
                </Link>
              </div>
            )}
          </div>
          <div className="relative" data-popup="">
            <button
              className="icon"
              aria-label="Account menu"
              aria-expanded={pop === "profile"}
              onClick={() => toggle("profile")}
            >
              {avatar}
            </button>
            {pop === "profile" && (
              <div className="pop stack">
                <strong>{name}</strong>
                <p>{email}</p>
                <Link href={url(supplier, "settings")} className="link">
                  Settings
                </Link>
                <form action={logout}>
                  <button className="btn">Sign out</button>
                </form>
              </div>
            )}
          </div>
        </header>
        <main className="content">
          {sample && (
            <div className="row muted text-xs!">
              <span className="pill">Sample workspace</span>Illustrative records
              only · {name}
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
