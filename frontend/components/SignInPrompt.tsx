"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { createContext, useContext, useEffect, useState } from "react";

// Popup shown when a guest tries to save or rate. Any component can open it with
// useSignInPrompt()("Sign in to rate Dune").

const PromptContext = createContext<(title: string) => void>(() => {});

export const useSignInPrompt = () => useContext(PromptContext);

export function SignInPromptProvider({ children }: { children: React.ReactNode }) {
  const [title, setTitle] = useState<string | null>(null);

  useEffect(() => {
    if (!title) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setTitle(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [title]);

  return (
    <PromptContext.Provider value={setTitle}>
      {children}
      {title && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setTitle(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="signin-prompt-title"
            className="relative w-full max-w-sm rounded-xl border border-white/10 bg-surface p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              aria-label="Close"
              title="Close"
              onClick={() => setTitle(null)}
              className="absolute right-3 top-3 rounded-md p-1 text-muted hover:bg-white/10 hover:text-foreground"
            >
              <X size={18} />
            </button>
            <h2 id="signin-prompt-title" className="pr-6 text-lg font-semibold">
              {title}
            </h2>
            <p className="mt-1 text-sm text-muted">
              Your saves and ratings shape your recommendations.
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <Link
                href="/login"
                onClick={() => setTitle(null)}
                className="text-sm text-muted hover:text-foreground"
              >
                Log in
              </Link>
              <Link
                href="/signup"
                onClick={() => setTitle(null)}
                className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background hover:bg-white/85"
              >
                Sign up
              </Link>
            </div>
          </div>
        </div>
      )}
    </PromptContext.Provider>
  );
}
