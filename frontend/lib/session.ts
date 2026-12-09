"use client";

import { useSyncExternalStore } from "react";
import * as api from "./api";
import type { LoggedIn, User } from "./types";

// Who's signed in and their lists, loaded from the API. Only the user, the login token and the onboarding flag
// are kept in localStorage; the lists are fetched again on every visit (sync()).
//
// The rules live in the backend (MySQL triggers), and the screen mirrors them right away (optimistic update):
// - watchlist = the backend's `saved` list.
// - Marking a movie watched takes it off the watchlist.
// - A rating needs a watched movie: rating marks it watched; un-watching removes the rating (and review).
// - Removing just the rating keeps the movie watched.
// If a call fails, the lists are read again from the API so the screen matches the database.

export type Session = {
  ready: boolean; // false during server render, true once the browser state is read
  user: User | null;
  token: string | null;
  watchlist: number[]; // movie ids, oldest first
  watched: number[]; // movie ids, oldest first
  ratings: Record<number, number>;
  reviews: Record<number, string>;
  favoriteGenres: string[]; // preferences.genre_ids on the backend (names here)
  loved: number[]; // preferences.movie_ids: picked during onboarding, liked without a rating
  dismissed: number[]; // "Not tonight" this visit (the backend keeps them all and the engine skips them)
  needsOnboarding: boolean; // true from sign-up until onboarding is finished or skipped
  version: number; // goes up after every change the API accepted, so pages know to fetch again
};

const KEY = "movierec-session";
const LISTS = {
  watchlist: [],
  watched: [],
  ratings: {},
  reviews: {},
  favoriteGenres: [],
  loved: [],
  dismissed: [],
} satisfies Partial<Session>;
const BLANK = { user: null, token: null, needsOnboarding: false, version: 0, ...LISTS };
const SERVER: Session = { ...BLANK, ready: false };
const EMPTY: Session = { ...BLANK, ready: true };

let state: Session | null = null;
const listeners = new Set<() => void>();

function load(): Session {
  if (state) return state;
  try {
    const { user = null, token = null, needsOnboarding = false } = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    state = user && token ? { ...EMPTY, user, token, needsOnboarding } : EMPTY;
  } catch {
    state = EMPTY;
  }
  api.setApiToken(state.token, expired);
  if (state.user) void sync();
  return state;
}

function set(patch: Partial<Session>) {
  const s = { ...load(), ...patch };
  state = s;
  localStorage.setItem(KEY, JSON.stringify({ user: s.user, token: s.token, needsOnboarding: s.needsOnboarding }));
  listeners.forEach((l) => l());
}

// The token stopped working (expired, or logged out elsewhere): back to /login.
function expired() {
  api.setApiToken(null, expired);
  set(BLANK);
}

// Read every list from the API. Lists come newest first; the session keeps them oldest first.
async function sync() {
  const user = load().user;
  if (!user) return;
  try {
    const [watchlist, watched, ratings, prefs, genres] = await Promise.all([
      api.getWatchlist(user.user_id),
      api.getWatched(user.user_id),
      api.getRatings(user.user_id),
      api.getPreferences(user.user_id),
      api.getGenres(),
    ]);
    if (load().user?.user_id !== user.user_id) return; // signed out meanwhile
    const name = new Map(genres.map((g) => [g.genre_id, g.name]));
    set({
      watchlist: watchlist.map((m) => m.movie_id).reverse(),
      watched: watched.map((m) => m.movie_id).reverse(),
      ratings: Object.fromEntries(ratings.map((r) => [r.movie_id, r.rating])),
      reviews: Object.fromEntries(ratings.flatMap((r) => (r.review ? [[r.movie_id, r.review]] : []))),
      favoriteGenres: prefs.genre_ids.flatMap((id) => name.get(id) ?? []),
      loved: prefs.movie_ids,
      version: load().version + 1,
    });
  } catch {
    // The API is down: keep what's on screen. Pages that fetch show their own error.
  }
}

// Show the change now, then send it. Success bumps `version`; failure reloads the lists from the API.
async function change(patch: Partial<Session>, send: (userId: number) => Promise<unknown>) {
  const user = load().user;
  if (!user) return;
  set(patch);
  try {
    await send(user.user_id);
    set({ version: load().version + 1 });
  } catch (e) {
    await sync();
    throw e;
  }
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
function omit<T>(r: Record<number, T>, id: number): Record<number, T> {
  const out = { ...r };
  delete out[id];
  return out;
}

export const isWatched = (s: Session, movieId: number) => s.watched.includes(movieId);
export const onWatchlist = (s: Session, movieId: number) => s.watchlist.includes(movieId);

// A failed change has already been undone on screen (sync()); log it rather than crash a click handler.
const quietly = (p: Promise<unknown>) => p.catch((e) => console.warn(e instanceof Error ? e.message : e));

export const session = {
  // After POST /api/login.
  signIn(login: LoggedIn) {
    const { token, ...user } = login;
    api.setApiToken(token, expired);
    set({ ...BLANK, user, token });
    void sync();
  },
  // After POST /api/users: a brand-new user, sent to onboarding next.
  signUp(login: LoggedIn) {
    session.signIn(login);
    set({ needsOnboarding: true });
  },
  signOut() {
    if (load().token) void api.logOutOfApi().catch(() => {}); // ends this login on the server
    api.setApiToken(null, expired);
    set(BLANK);
  },
  toggleWatchlist(movieId: number) {
    session.setOnWatchlist(movieId, !onWatchlist(load(), movieId));
  },
  // Put on or take off the watchlist (unlike toggle, safe to call twice).
  setOnWatchlist(movieId: number, on: boolean) {
    const s = load();
    return quietly(
      change({ watchlist: on ? withId(s.watchlist, movieId) : without(s.watchlist, movieId) }, (u) =>
        on ? api.addToWatchlist(u, movieId) : api.removeFromWatchlist(u, movieId),
      ),
    );
  },
  // Watched on: off the watchlist. Watched off: the rating and review go too.
  setWatched(movieId: number, watched: boolean) {
    const s = load();
    const patch = watched
      ? { watched: withId(s.watched, movieId), watchlist: without(s.watchlist, movieId) }
      : { watched: without(s.watched, movieId), ratings: omit(s.ratings, movieId), reviews: omit(s.reviews, movieId) };
    return quietly(change(patch, (u) => (watched ? api.markWatched(u, movieId) : api.unmarkWatched(u, movieId))));
  },
  // A rating marks the movie watched. null removes the rating (and its review) but keeps it watched.
  rate(movieId: number, rating: number | null) {
    const s = load();
    if (rating === null)
      return quietly(
        change({ ratings: omit(s.ratings, movieId), reviews: omit(s.reviews, movieId) }, (u) => api.deleteRating(u, movieId)),
      );
    const patch = {
      ratings: { ...s.ratings, [movieId]: rating },
      watched: withId(s.watched, movieId),
      watchlist: without(s.watchlist, movieId),
    };
    return quietly(change(patch, (u) => api.putRating(u, movieId, rating, s.reviews[movieId] ?? null)));
  },
  // "Not tonight" on a pick, or undoing it.
  setDismissed(movieId: number, dismissed: boolean) {
    const s = load();
    return change({ dismissed: dismissed ? withId(s.dismissed, movieId) : without(s.dismissed, movieId) }, (u) =>
      dismissed ? api.dismissRecommendation(u, movieId) : api.undismissRecommendation(u, movieId),
    );
  },
  // A review belongs to a rating (same row): it needs stars first.
  review(movieId: number, text: string | null) {
    const s = load();
    const stars = s.ratings[movieId];
    if (stars === undefined) return Promise.resolve();
    const reviews = text ? { ...s.reviews, [movieId]: text } : omit(s.reviews, movieId);
    return quietly(change({ reviews }, (u) => api.putRating(u, movieId, stars, text)));
  },
  // Onboarding's Finish: streaming services, favorite genres and the loved movies, in one PUT preferences.
  // Loved movies count as liked (no stars) and are marked watched by the backend.
  async finishOnboarding(genres: string[], loved: number[], providerIds: number[]) {
    const user = load().user;
    if (!user) return;
    const all = await api.getGenres();
    const prefs = await api.getPreferences(user.user_id);
    await api.putPreferences(user.user_id, {
      ...prefs,
      genre_ids: all.filter((g) => genres.includes(g.name)).map((g) => g.genre_id),
      movie_ids: loved,
      provider_ids: providerIds,
    });
    set({ needsOnboarding: false });
    await sync();
  },
  skipOnboarding() {
    set({ needsOnboarding: false });
  },
};
