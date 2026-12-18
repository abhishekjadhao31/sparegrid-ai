"use client";
import { useRef } from "react";
import { useFormStatus } from "react-dom";
import { updateOrder } from "@/app/orders";
import { Button } from "./ui/button";
function Submit({ label, op }: { label: string; op: string }) {
  const { pending } = useFormStatus();
  return (
    <Button
      className={
        ["reject", "decline", "cancel"].includes(op)
          ? "text-red-800 border-red-200 hover:bg-red-50"
          : "self-end"
      }
      variant={
        ["reject", "decline", "cancel", "mark", "mark_all"].includes(op)
          ? "outline"
          : "default"
      }
      disabled={pending}
    >
      {pending ? "Saving…" : label}
    </Button>
  );
}
export function OrderForm({
  op,
  label,
  supplier,
  request,
  quote,
  notification,
  children,
  confirm,
}: {
  op: string;
  label: string;
  supplier: boolean;
  request?: string;
  quote?: string;
  notification?: string;
  children?: React.ReactNode;
  confirm?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    approved = useRef(false);
  return (
    <form
      action={updateOrder}
      onSubmit={(e) => {
        if (confirm && !approved.current) {
          e.preventDefault();
          dialog.current?.showModal();
        }
        approved.current = false;
      }}
      className="account gap-3"
    >
      <input type="hidden" name="action" value={op} />
      <input
        type="hidden"
        name="view"
        value={supplier ? "supplier" : "factory"}
      />
      {request && <input type="hidden" name="request" value={request} />}
      {quote && <input type="hidden" name="quote" value={quote} />}
      {notification && (
        <input type="hidden" name="notification" value={notification} />
      )}
      {children}
      <Submit label={label} op={op} />
      {confirm && (
        <dialog aria-label="Confirm action" ref={dialog}>
          <h2>{label}</h2>
          <p className="my-5">{confirm}</p>
          <div className="row">
            <button
              type="button"
              className="btn"
              onClick={() => dialog.current?.close()}
            >
              Go back
            </button>
            <button
              type="button"
              className="btn primary"
              onClick={(e) => {
                dialog.current?.close();
                approved.current = true;
                e.currentTarget.form?.requestSubmit();
                approved.current = false;
              }}
            >
              Confirm action
            </button>
          </div>
        </dialog>
      )}
    </form>
  );
}
