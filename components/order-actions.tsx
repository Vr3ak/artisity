"use client";

import { createClient } from "@/lib/supabase/client";
import { cn, errorText } from "@/lib/utils";
import { FormError } from "@/components/auth-parts";
import { Modal, modalButton } from "@/components/modal";
import { Download, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

const pill =
  "inline-flex h-11 items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50";

const HINTS: Record<"artist" | "buyer", Record<string, string>> = {
  artist: {
    pending: "Agree on payment in the chat below. Confirm once the money has arrived, and the buyer can download the file.",
    paid: "Paid. The buyer can download the file from this page.",
    cancelled: "This order was cancelled.",
  },
  buyer: {
    pending: "Pay the artist as you agree in the chat below. Once they confirm your payment, the download appears here.",
    paid: "Payment confirmed. Your download is ready.",
    cancelled: "This order was cancelled.",
  },
};

export function OrderActions({
  orderId,
  status,
  side,
  file,
}: {
  orderId: string;
  status: string;
  side: "artist" | "buyer";
  file: { path: string; name: string } | null;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const update = async (to: "paid" | "cancelled") => {
    setBusy(to);
    setError(null);
    const { error } = await createClient().from("orders").update({ status: to }).eq("id", orderId);
    setBusy(null);
    setConfirming(false);
    if (!error) return router.refresh();
    setError(error.code === "23514" ? error.message : errorText(error, "Couldn't update the order. Try again."));
  };

  const download = async () => {
    if (!file) return;
    setBusy("download");
    setError(null);
    const { data, error } = await createClient()
      .storage.from("shop-files")
      .createSignedUrl(file.path, 60, { download: file.name });
    setBusy(null);
    if (error) return setError("Couldn't prepare the download. Try again.");
    window.location.assign(data.signedUrl);
  };

  return (
    <div className="flex flex-col gap-3 border-t pt-5">
      <p className="text-sm text-muted-foreground">{HINTS[side][status]}</p>
      <div className="flex flex-wrap gap-2">
        {status === "paid" && side === "buyer" && file && (
          <button type="button" onClick={download} disabled={busy !== null} className={cn(pill, "bg-primary text-primary-foreground hover:bg-primary/90")}>
            {busy === "download" ? <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" /> : <Download aria-hidden className="size-4" />}
            Download {file.name}
          </button>
        )}
        {status === "pending" && side === "artist" && (
          <button type="button" onClick={() => update("paid")} disabled={busy !== null} className={cn(pill, "bg-primary text-primary-foreground hover:bg-primary/90")}>
            {busy === "paid" && <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />}
            Confirm payment received
          </button>
        )}
        {status === "pending" && (
          <button type="button" onClick={() => setConfirming(true)} disabled={busy !== null} className={cn(pill, "border border-input text-foreground hover:bg-secondary")}>
            {side === "artist" ? "Decline order" : "Cancel order"}
          </button>
        )}
      </div>
      <FormError message={confirming ? null : error} />
      {confirming && (
        <Modal labelledBy="cancel-order-title" onClose={() => busy === null && setConfirming(false)}>
          <h2 id="cancel-order-title" className="text-lg font-bold">
            {side === "artist" ? "Decline this order?" : "Cancel this order?"}
          </h2>
          <p className="text-sm text-muted-foreground">
            It closes for both of you and can&apos;t be reopened. You can still talk in chat.
          </p>
          <FormError message={error} />
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" autoFocus onClick={() => setConfirming(false)} disabled={busy !== null} className={modalButton.quiet}>
              Keep it
            </button>
            <button type="button" onClick={() => update("cancelled")} disabled={busy !== null} className={modalButton.danger}>
              {busy === "cancelled" ? "Saving…" : side === "artist" ? "Decline" : "Cancel order"}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
