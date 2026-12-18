import { PublicNav } from "@/components/public";
import Link from "next/link";
export function Dashboard({
  supplier = false,
  children,
}: {
  supplier?: boolean;
  children: React.ReactNode;
}) {
  return (
    <>
      <PublicNav />
      <main className="wrap py-12">
        <p className="label text-teal-800">
          Sample workspace · {supplier ? "Dealer & workshop" : "Factory"}
        </p>
        <div className="flex flex-wrap justify-between items-center gap-4 mt-3 mb-6">
          <h1 className="text-4xl tracking-tight font-bold">
            {supplier ? "Supplier dashboard" : "Factory dashboard"}
          </h1>
          <Link
            className="underline"
            href={supplier ? "/demo/factory" : "/demo/supplier"}
          >
            Switch to {supplier ? "factory" : "supplier"}
          </Link>
        </div>
        <p className="bg-teal-50 rounded-lg p-4 mb-6 text-sm">
          Sample records only. Availability is unconfirmed. Industrial
          compatibility requires engineering validation.
        </p>
        {children}
      </main>
    </>
  );
}
