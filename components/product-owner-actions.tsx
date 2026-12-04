"use client";

import { createClient } from "@/lib/supabase/client";
import { FormError } from "@/components/auth-parts";
import { Modal, modalButton } from "@/components/modal";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function ProductOwnerActions({
  productId,
  listed,
  imagePaths,
  filePath,
  pillClass,
  circleClass,
}: {
  productId: string;
  listed: boolean;
  imagePaths: string[];
  filePath: string;
  pillClass: string;
  circleClass: string;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<"toggle" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const toggle = async () => {
    setBusy("toggle");
    setError(null);
    const { error } = await createClient().from("products").update({ listed: !listed }).eq("id", productId);
    setBusy(null);
    if (error) return setError(error.message);
    router.refresh();
  };

  const remove = async () => {
    setBusy("delete");
    setError(null);
    const supabase = createClient();
    const { error } = await supabase.from("products").delete().eq("id", productId);
    if (error) {
      setBusy(null);
      return setError(
        error.code === "23503"
          ? "Someone has ordered this, so it can't be deleted. Hide it instead and it disappears from the shop."
          : error.message,
      );
    }
    await Promise.all([
      supabase.storage.from("profile-images").remove(imagePaths),
      supabase.storage.from("shop-files").remove([filePath]),
    ]);
    router.push("/profile?tab=shop");
    router.refresh();
  };

  return (
    <>
      <button
        type="button"
        onClick={toggle}
        disabled={busy !== null}
        aria-label={listed ? "Hide from the shop" : "Show in the shop"}
        title={listed ? "Hide from the shop" : "Show in the shop"}
        className={circleClass}
      >
        {busy === "toggle" ? (
          <Loader2 className="size-5 animate-spin motion-reduce:animate-none" />
        ) : listed ? (
          <EyeOff className="size-5" />
        ) : (
          <Eye className="size-5" />
        )}
      </button>
      <button type="button" onClick={() => setOpen(true)} className={pillClass}>
        Delete
      </button>
      {error && !open && (
        <p role="alert" className="basis-full text-sm text-destructive">
          {error}
        </p>
      )}
      {open && (
        <Modal labelledBy="delete-product-title" onClose={() => busy === null && setOpen(false)}>
          <h2 id="delete-product-title" className="text-lg font-bold">
            Delete this product?
          </h2>
          <p className="text-sm text-muted-foreground">
            The listing, its images and the download are removed. This can&apos;t be undone.
          </p>
          <FormError message={error} />
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" autoFocus onClick={() => setOpen(false)} disabled={busy !== null} className={modalButton.quiet}>
              Cancel
            </button>
            <button type="button" onClick={remove} disabled={busy !== null} className={modalButton.danger}>
              {busy === "delete" ? "Deleting…" : "Delete"}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
