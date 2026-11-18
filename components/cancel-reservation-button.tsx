"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "./ui/button";
import { display, type Script } from "@/lib/translit";

export function CancelReservationButton({ id, script }: { id: string; script: Script }) {
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={loading}
      onClick={async () => {
        if (!confirm(display("Da li želite da otkažete rezervaciju?", script))) return;
        setLoading(true);
        await fetch(`/api/reservations/${id}`, { method: "DELETE" });
        setLoading(false);
        router.refresh();
      }}
    >
      {loading ? "..." : display("Otkaži", script)}
    </Button>
  );
}
