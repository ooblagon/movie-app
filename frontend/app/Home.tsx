"use client";

import { TonightPick } from "@/components/TonightPick";
import { useSession } from "@/lib/session";

// Home: one pick at a time (FRONTEND_PLAN.md §6). AuthGate only shows it signed in.
export function Home() {
  const { user } = useSession();
  // key: a different user starts a fresh set of picks.
  return user ? <TonightPick key={user.user_id} /> : null;
}
