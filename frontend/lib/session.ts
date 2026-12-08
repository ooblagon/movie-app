"use client";

import { useSyncExternalStore } from "react";
import { DEMO_USERS } from "./mock-users";
import type { User } from "./types";

// Mock session kept in localStorage: who's signed in and their lists.
// When the backend is ready, the lists come from the API and this only keeps the user.
// Each username's lists are also kept under ACCOUNTS, so logging out and back in (or switching demo users)
// brings them back, the way the backend would.
//
// The rules match the backend (CLAUDE.md "Recommendation engine" + the watched proposal in FRONTEND_PLAN.md §8):
// - watchlist = the backend's `saved` list.
// - Marking a movie watched takes it off the watchlist.
// - A rating needs a watched movie: rating marks it watched; un-watching removes the rating (and review).
// - Removing just the rating keeps the movie watched.

export type Session = {
  ready: boolean; // false during server render, true once the browser state is read
  user: User | null;
  watchlist: number[]; // movie ids, oldest first
  watched: number[]; // movie ids, oldest first
  ratings: Record<number, number>;
  reviews: Record<number, string>;
  favoriteGenres: string[]; // preferences.genre_ids on the backend (names here)
  dismissed: number[]; // recommendations the user turned down ("Not tonight"); the engine skips them
  needsOnboarding: boolean; // true from sign-up until onboarding is finished or skipped
};

type Data = Omit<Session, "ready">;

const KEY = "movierec-session";
const ACCOUNTS = "movierec-accounts";
const BLANK: Data = {
  user: null,
  watchlist: [],
  watched: [],
  ratings: {},
  reviews: {},
  favoriteGenres: [],
  dismissed: [],
  needsOnboarding: false,
};
const SERVER: Session = { ...BLANK, ready: false };
const EMPTY: Session = { ...BLANK, ready: true };

let state: Session | null = null;
const listeners = new Set<() => void>();

function load(): Session {
  if (state) return state;
  try {
    const raw = localStorage.getItem(KEY);
    const saved = raw ? JSON.parse(raw) : {};
    // Sessions from before the watchlist used `saved`, and rated movies weren't marked watched.
    const watchlist: number[] = saved.watchlist ?? saved.saved ?? [];
    const ratings: Record<number, number> = saved.ratings ?? {};
    const watched: number[] = saved.watched ?? Object.keys(ratings).map(Number);
    delete saved.saved;
    state = { ...EMPTY, ...saved, watchlist, watched, ratings, ready: true };
  } catch {
    state = EMPTY;
  }
  return state!;
}

type Accounts = Record<string, Data>; // keyed by lowercased username (MySQL compares names case-insensitively)

function accounts(): Accounts {
  try {
    return JSON.parse(localStorage.getItem(ACCOUNTS) ?? "{}");
  } catch {
    return {};
  }
}

function set(next: Data) {
  state = { ...next, ready: true };
  localStorage.setItem(KEY, JSON.stringify(next));
  if (next.user) localStorage.setItem(ACCOUNTS, JSON.stringify({ ...accounts(), [next.user.username.toLowerCase()]: next }));
  listeners.forEach((l) => l());
}

// A demo user's lists the first time they log in on this browser.
function demoData(user: User): Data | null {
  const d = DEMO_USERS.find((u) => u.username === user.username);
  if (!d) return null;
  const watched = Object.keys(d.ratings).map(Number);
  return { ...BLANK, user, ratings: d.ratings, watched, watchlist: d.watchlist, favoriteGenres: d.favoriteGenres };
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useSession(): Session {
  return useSyncExternalStore(subscribe, load, () => SERVER);
}

const without = (ids: number[], id: number) => ids.filter((x) => x !== id);
const withId = (ids: number[], id: number) => (ids.includes(id) ? ids : [...ids, id]);

export const isWatched = (s: Session, movieId: number) => s.watched.includes(movieId);
export const onWatchlist = (s: Session, movieId: number) => s.watchlist.includes(movieId);

export const session = {
  // Users this browser knows about (mock of the backend's users table, see lib/api.ts).
  accounts(): User[] {
    return Object.values(accounts()).flatMap((a) => (a.user ? [a.user] : []));
  },
  // Log in (after POST /api/login): that user's lists. Mock: what this browser kept for them, else the seed.
  signIn(user: User) {
    const kept = accounts()[user.username.toLowerCase()];
    set(kept ?? demoData(user) ?? { ...BLANK, user });
  },
  // Sign up (after POST /api/users): a brand-new user with empty lists, sent to onboarding next.
  signUp(user: User) {
    set({ ...BLANK, user, needsOnboarding: true });
  },
  // The user's lists stay under ACCOUNTS for the next log in.
  signOut() {
    set(BLANK);
  },
  toggleWatchlist(movieId: number) {
    const s = load();
    set({ ...s, watchlist: onWatchlist(s, movieId) ? without(s.watchlist, movieId) : [...s.watchlist, movieId] });
  },
  // Put on or take off the watchlist (unlike toggle, safe to call twice).
  setOnWatchlist(movieId: number, on: boolean) {
    const s = load();
    set({ ...s, watchlist: on ? withId(s.watchlist, movieId) : without(s.watchlist, movieId) });
  },
  // Watched on: off the watchlist. Watched off: the rating and review go too.
  setWatched(movieId: number, watched: boolean) {
    const s = load();
    if (watched) {
      set({ ...s, watched: withId(s.watched, movieId), watchlist: without(s.watchlist, movieId) });
      return;
    }
    const ratings = { ...s.ratings };
    const reviews = { ...s.reviews };
    delete ratings[movieId];
    delete reviews[movieId];
    set({ ...s, watched: without(s.watched, movieId), ratings, reviews });
  },
  // A rating marks the movie watched. null removes the rating (and its review) but keeps it watched.
  rate(movieId: number, rating: number | null) {
    const s = load();
    const ratings = { ...s.ratings };
    const reviews = { ...s.reviews };
    if (rating === null) {
      delete ratings[movieId];
      delete reviews[movieId]; // a review belongs to a rating (same DB row)
      set({ ...s, ratings, reviews });
      return;
    }
    ratings[movieId] = rating;
    set({ ...s, ratings, watched: withId(s.watched, movieId), watchlist: without(s.watchlist, movieId) });
  },
  // Mock of POST .../recommendations/:movie_id/dismiss and the proposed un-dismiss (see lib/api.ts).
  setDismissed(movieId: number, dismissed: boolean) {
    const s = load();
    set({ ...s, dismissed: dismissed ? withId(s.dismissed, movieId) : without(s.dismissed, movieId) });
  },
  review(movieId: number, text: string | null) {
    const s = load();
    const reviews = { ...s.reviews };
    if (text) reviews[movieId] = text;
    else delete reviews[movieId];
    set({ ...s, reviews });
  },
  // Onboarding's Finish: favorite genres (PUT preferences) and each loved movie as a 5-star rating.
  finishOnboarding(genres: string[], loved: number[]) {
    const s = load();
    const ratings = { ...s.ratings };
    for (const id of loved) ratings[id] = 5;
    const watched = loved.reduce(withId, s.watched);
    const watchlist = s.watchlist.filter((id) => !loved.includes(id));
    set({ ...s, favoriteGenres: genres, ratings, watched, watchlist, needsOnboarding: false });
  },
  skipOnboarding() {
    set({ ...load(), needsOnboarding: false });
  },
};
