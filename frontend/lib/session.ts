"use client";

import { useSyncExternalStore } from "react";
import type { User } from "./types";

// Mock session kept in localStorage: who's signed in, what they saved and rated.
// When the backend is ready, saved/ratings come from the API and this only keeps the user.

export type Session = {
  ready: boolean; // false during server render, true once the browser state is read
  user: User | null;
  saved: number[];
  ratings: Record<number, number>;
  reviews: Record<number, string>;
};

const KEY = "movierec-session";
const SERVER: Session = { ready: false, user: null, saved: [], ratings: {}, reviews: {} };
const EMPTY: Session = { ready: true, user: null, saved: [], ratings: {}, reviews: {} };

let state: Session | null = null;
const listeners = new Set<() => void>();

function load(): Session {
  if (state) return state;
  try {
    const raw = localStorage.getItem(KEY);
    state = raw ? { ...EMPTY, ...JSON.parse(raw), ready: true } : EMPTY;
  } catch {
    state = EMPTY;
  }
  return state!;
}

function set(next: Omit<Session, "ready">) {
  state = { ...next, ready: true };
  localStorage.setItem(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useSession(): Session {
  return useSyncExternalStore(subscribe, load, () => SERVER);
}

export const session = {
  signIn(username: string) {
    set({ ...load(), user: { user_id: 1, username } });
  },
  signOut() {
    set({ user: null, saved: [], ratings: {}, reviews: {} });
  },
  toggleSaved(movieId: number) {
    const s = load();
    const saved = s.saved.includes(movieId)
      ? s.saved.filter((id) => id !== movieId)
      : [...s.saved, movieId];
    set({ ...s, saved });
  },
  rate(movieId: number, rating: number | null) {
    const s = load();
    const ratings = { ...s.ratings };
    const reviews = { ...s.reviews };
    if (rating === null) {
      delete ratings[movieId];
      delete reviews[movieId]; // a review belongs to a rating (same DB row)
    } else ratings[movieId] = rating;
    set({ ...s, ratings, reviews });
  },
  review(movieId: number, text: string | null) {
    const s = load();
    const reviews = { ...s.reviews };
    if (text) reviews[movieId] = text;
    else delete reviews[movieId];
    set({ ...s, reviews });
  },
};
