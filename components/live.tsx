"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { browserClient } from "@/lib/supabase";
export function Live({ organizationId }: { organizationId: string }) {
  const router = useRouter();
  useEffect(() => {
    // The loopback Auth double has no WebSocket endpoint.
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL?.startsWith("https://")) return;
    const client = browserClient();
    let timer: ReturnType<typeof setTimeout>;
    function refresh() {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (
          !document.hidden &&
          !document.querySelector("dialog[open],form:focus-within")
        )
          router.refresh();
      }, 500);
    }
    const channel = client
      .channel("workspace-changes")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "workspace_updates",
          filter: "id=eq." + organizationId,
        },
        refresh,
      )
      .subscribe();
    const poll = setInterval(refresh, 90000);
    return () => {
      clearTimeout(timer);
      clearInterval(poll);
      void client.removeChannel(channel);
    };
  }, [router, organizationId]);
  return null;
}
