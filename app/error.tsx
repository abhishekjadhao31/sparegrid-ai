"use client";
import { Button } from "@/components/ui/button";
export default function ErrorPage({
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <main className="wrap py-16">
      <p role="alert">Could not load this view.</p>
      <Button onClick={reset}>Try again</Button>
    </main>
  );
}
