import Link from "next/link";
import { Button } from "@/components/ui/button";
export const metadata = { title: "Page not found" };
export default function Missing() {
  return (
    <main className="wrap py-16">
      <h1 className="text-3xl font-bold mb-5">Page not found</h1>
      <Button asChild>
        <Link href="/">Back to SpareGrid AI</Link>
      </Button>
    </main>
  );
}
