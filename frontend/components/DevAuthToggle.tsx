"use client";

import { session, useSession } from "@/lib/session";

// Development only: one click to flip between guest and signed in (as "demo").
// Not rendered in production builds (see app/layout.tsx).
export function DevAuthToggle() {
  const { ready, user } = useSession();
  if (!ready) return null;

  return (
    <button
      type="button"
      onClick={() => (user ? session.signOut() : session.signIn("demo"))}
      title="Development only: switch between signed in and signed out"
      className="fixed bottom-[calc(64px+env(safe-area-inset-bottom))] right-4 z-50 mouse:bottom-4 flex items-center gap-2 rounded-full border border-amber-400/40 bg-black/85 py-1.5 pl-1.5 pr-3.5 text-xs font-medium shadow-lg backdrop-blur hover:border-amber-400/80"
    >
      <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-black">DEV</span>
      <span className="text-muted">{user ? `Signed in as ${user.username}` : "Signed out"}</span>
      <span className="text-foreground">· {user ? "Sign out" : "Sign in"}</span>
    </button>
  );
}
