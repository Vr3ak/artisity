"use client";

import { X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useRef } from "react";

const AuthModalContext = createContext<{ close: () => void } | null>(null);
export const useAuthModal = () => useContext(AuthModalContext);

export function AuthModal({
  path,
  label,
  children,
}: {
  path: string;
  label: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const open = usePathname() === path;
  const dialog = useRef<HTMLDialogElement>(null);
  const refreshOnClose = useRef(false);

  useEffect(() => {
    if (!open) return;
    dialog.current?.showModal();
    return () => {
      if (refreshOnClose.current) {
        refreshOnClose.current = false;
        router.refresh();
      }
    };
  }, [open, router]);

  if (!open) return null;

  const close = () => {
    refreshOnClose.current = true;
    router.back();
  };

  return (
    <AuthModalContext value={{ close }}>
      <dialog
        ref={dialog}
        aria-label={label}
        onClose={() => router.back()}
        onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
        className="fixed inset-0 m-0 size-full max-h-none max-w-none flex-col overflow-y-auto border-0 bg-scrim p-4 text-foreground animate-in fade-in-0 backdrop:bg-transparent open:flex motion-reduce:animate-none sm:p-6"
      >
        <div className="m-auto flex w-full max-w-md flex-col gap-3 duration-300 ease-out animate-in slide-in-from-bottom-6 motion-reduce:animate-none">
          <button
            type="button"
            aria-label="Close"
            onClick={() => dialog.current?.close()}
            className="flex size-10 items-center justify-center self-end rounded-full bg-nav transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-5" />
          </button>
          {children}
        </div>
      </dialog>
    </AuthModalContext>
  );
}
