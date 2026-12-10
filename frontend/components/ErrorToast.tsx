"use client";

import { X } from "lucide-react";
import { useEffect } from "react";
import { session, useSession } from "@/lib/session";

const SHOW_MS = 6000;

// One place for "the server refused that": any save, watched, rating, review or dismiss that failed. The
// change is already undone on screen (lib/session.ts), so this only says why. In app/layout.tsx.
export function ErrorToast() {
  const { error } = useSession();
  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => session.dismissError(), SHOW_MS);
    return () => clearTimeout(t);
  }, [error]);
  if (!error) return null;

  return (
    <div
      role="alert"
      key={error.id}
      className="fixed bottom-[calc(68px+env(safe-area-inset-bottom))] left-1/2 z-[60] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-xl bg-red-500 py-3 pl-5 pr-3 text-sm text-white shadow-lg motion-safe:animate-pop-in mouse:bottom-6"
    >
      <span>Couldn&apos;t save that: {error.text}</span>
      <button type="button" onClick={() => session.dismissError()} aria-label="Dismiss" className="rounded-md p-1 hover:bg-white/15">
        <X size={16} aria-hidden />
      </button>
    </div>
  );
}
