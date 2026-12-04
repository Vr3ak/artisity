"use client";

import { createClient } from "@/lib/supabase/client";
import { openConversation } from "@/lib/conversations";
import { errorText } from "@/lib/utils";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

// Creates a pending order (the database fills in the seller and price), opens the chat
// with the artist so they can agree on payment, then goes to the order page.
export function BuyButton({
  productId,
  userId,
  artistId,
  label,
  className,
}: {
  productId: string;
  userId: string;
  artistId: string;
  label: string;
  className: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const buy = async () => {
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const { data, error } = await supabase.from("orders").insert({ product_id: productId }).select("id").single();
    if (error) {
      setBusy(false);
      if (error.code === "23505") return router.refresh(); // already has a pending order; the page links to it
      return setError(error.code === "23514" ? error.message : errorText(error, "Couldn't place the order. Try again."));
    }
    await openConversation(supabase, userId, artistId).catch(() => null);
    router.push(`/orders/${data.id}`);
  };

  return (
    <>
      <button type="button" onClick={buy} disabled={busy} aria-busy={busy} className={className}>
        {busy && <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />}
        {label}
      </button>
      {error && (
        <p role="alert" className="basis-full text-sm text-destructive">
          {error}
        </p>
      )}
    </>
  );
}
