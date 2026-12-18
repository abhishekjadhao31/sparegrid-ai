"use client";
import Link from "next/link";
import { Button } from "@/components/ui/button";
export default function ErrorPage({
  retry,
}: {
  error: Error;
  retry: () => void;
}) {
  return (
    <main className="wrap py-16">
      <h1 role="alert">Could not load this view</h1>
      <p className="my-4">
        Check your connection and try again. If you submitted an order, check
        its status before resubmitting.
      </p>
      <Link className="link mr-4" href="/">
        Back to SpareGrid AI
      </Link>
      <Button onClick={retry}>Try again</Button>
    </main>
  );
}
