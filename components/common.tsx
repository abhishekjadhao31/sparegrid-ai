"use client";
import { useState, useEffect, useRef, useSyncExternalStore } from "react";
import { X, Hexagon } from "lucide-react";
import Link from "next/link";
export function Brand() {
  return (
    <Link href="/" className="brand" aria-label="SpareGrid AI home">
      <Hexagon size={29} strokeWidth={2.4} />
      <span>SpareGrid AI</span>
    </Link>
  );
}
const subscribe = () => () => {};
export function DateText({ value }: { value: string }) {
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const date = new Date(value);
  return (
    <time dateTime={value}>
      {mounted
        ? date.toLocaleString(undefined, {
            dateStyle: "medium",
            timeStyle: "short",
          })
        : date.toUTCString()}
    </time>
  );
}
export function Modal({
  label,
  title,
  children,
  style = "btn",
  open = false,
}: {
  label: React.ReactNode;
  title: string;
  children: React.ReactNode;
  style?: string;
  open?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [mounted, mount] = useState(open);
  useEffect(() => {
    if (open) ref.current?.showModal();
  }, [open]);
  return (
    <>
      <button
        type="button"
        className={style}
        onClick={() => {
          mount(true);
          ref.current?.showModal();
        }}
      >
        {label}
      </button>
      <dialog ref={ref} aria-label={title}>
        <div className="between mb-4">
          <h2>{title}</h2>
          <button
            className="icon"
            type="button"
            aria-label="Close"
            onClick={() => ref.current?.close()}
          >
            <X />
          </button>
        </div>
        {mounted && children}
      </dialog>
    </>
  );
}
