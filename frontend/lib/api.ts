import type { Genre, LoggedIn, Movie, Preferences, Provider, RatedMovie, Recommendations, User } from "./types";

// Every backend call goes through this file: the Python API (the backend's CLAUDE.md, "API contract").
// Start it with `python -m movierec` in the repo root; set NEXT_PUBLIC_API_URL if it isn't on localhost:8000.
const API = `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"}/api`;

// A non-2xx answer from the API. `message` is the text to show the user.
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

// Usernames: 3-30 letters, digits or underscores; passwords: 8-128 characters (the backend answers 422 otherwise).
export const USERNAME = /^[A-Za-z0-9_]{3,30}$/;
export const MIN_PASSWORD = 8;
// Every seeded demo account (fake_...) has this password (the backend's scripts/seed_fake_users.py).
export const DEMO_PASSWORD = "demo-password";

// The login token, set by lib/session.ts. Sent as `Authorization: Bearer <token>`.
let token: string | null = null;
let onExpired: (() => void) | null = null;
export function setApiToken(next: string | null, expired: () => void) {
  token = next;
  onExpired = expired;
}

async function call<T>(method: string, path: string, body?: unknown, messages: Record<number, string> = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(API + path, {
      method,
      cache: "no-store",
      headers: {
        ...(body !== undefined && { "Content-Type": "application/json" }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "Can't reach the server. Is the API running (python -m movierec)?");
  }
  if (res.status === 401 && token && !path.startsWith("/login")) onExpired?.(); // logged out elsewhere, or expired
  if (!res.ok) {
    const detail = await res.json().then((j) => j.detail, () => null);
    throw new ApiError(res.status, messages[res.status] ?? (typeof detail === "string" ? detail : "Something went wrong. Try again."));
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

// --- accounts ---------------------------------------------------------------------------------------------

// The seeded demo accounts, for the one-click buttons on /login. Real accounts are never listed.
export const listUsers = () => call<User[]>("GET", "/users");

// Sign up: 201 with a login token; 409 if the name is taken.
export const signUp = (username: string, password: string) =>
  call<LoggedIn>("POST", "/users", { username, password }, { 409: "That username's taken" });

// Log in: a wrong password and an unknown username get the same 401.
export const logIn = (username: string, password: string) =>
  call<LoggedIn>("POST", "/login", { username, password }, { 401: "Wrong username or password" });

export const logOutOfApi = () => call<void>("POST", "/logout");

// --- catalog (open to everyone; with a token, movies carry the user's stars and flags) ---------------------

let genres: Promise<Genre[]> | null = null;
export function getGenres(): Promise<Genre[]> {
  genres ??= call<Genre[]>("GET", "/genres").catch((e) => {
    genres = null; // try again next time
    throw e;
  });
  return genres;
}

// Streaming services, most movies first. Cached like the genres; an empty list means no provider data yet.
let providers: Promise<Provider[]> | null = null;
export function getProviders(): Promise<Provider[]> {
  providers ??= call<Provider[]>("GET", "/providers").catch((e) => {
    providers = null;
    throw e;
  });
  return providers;
}

// Released movies, most popular first; with a genre name, only that genre.
export const getTrending = (limit = 20, genre?: string) =>
  call<Movie[]>("GET", `/movies/trending?limit=${limit}${genre ? `&genre=${encodeURIComponent(genre)}` : ""}`);

export const getUpcoming = (limit = 20) => call<Movie[]>("GET", `/movies/upcoming?limit=${limit}`);

// Onboarding's genre cards and poster wall use getTrending: popular titles are the ones people have seen
// (Rashid et al., docs/research/cold-start-onboarding.md §2).

export async function getMovie(id: number): Promise<Movie | null> {
  try {
    return await call<Movie>("GET", `/movies/${id}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

export const getSimilar = (id: number, limit = 6) => call<Movie[]>("GET", `/movies/${id}/similar?limit=${limit}`);

// --- the signed-in user's own data ------------------------------------------------------------------------

const me = (userId: number) => `/users/${userId}`;

// The engine's picks, grouped by taste. The backend reads the user's ratings, watchlist, watched movies,
// dismissals and preferences itself, and makes a fresh run whenever any of them changed since the last one.
export const getRecommendations = (userId: number) => call<Recommendations>("GET", `${me(userId)}/recommendations`);

// Unreleased movies picked from the user's tastes, soonest first.
export const getMyUpcoming = (userId: number, limit = 20) =>
  call<Movie[]>("GET", `${me(userId)}/upcoming?limit=${limit}`);

// "Not tonight" on a pick: no later run recommends it. DELETE undoes it (Undo, or Save on a skipped pick).
export const dismissRecommendation = (userId: number, movieId: number) =>
  call<void>("POST", `${me(userId)}/recommendations/${movieId}/dismiss`);
export const undismissRecommendation = (userId: number, movieId: number) =>
  call<void>("DELETE", `${me(userId)}/recommendations/${movieId}/dismiss`);

// The watchlist is the backend's `saved` list. Lists come newest first.
export const getWatchlist = (userId: number) => call<Movie[]>("GET", `${me(userId)}/saved`);
export const addToWatchlist = (userId: number, movieId: number) =>
  call<void>("POST", `${me(userId)}/saved`, { movie_id: movieId });
export const removeFromWatchlist = (userId: number, movieId: number) =>
  call<void>("DELETE", `${me(userId)}/saved/${movieId}`);

// Watched: marking takes the movie off the watchlist; unmarking deletes the rating too (backend triggers).
export const getWatched = (userId: number) => call<Movie[]>("GET", `${me(userId)}/watched`);
export const markWatched = (userId: number, movieId: number) => call<void>("PUT", `${me(userId)}/watched/${movieId}`);
export const unmarkWatched = (userId: number, movieId: number) =>
  call<void>("DELETE", `${me(userId)}/watched/${movieId}`);

// A rating marks the movie watched. Deleting it keeps the movie watched.
export const getRatings = (userId: number) => call<RatedMovie[]>("GET", `${me(userId)}/ratings`);
export const putRating = (userId: number, movieId: number, rating: number, review: string | null) =>
  call<void>("PUT", `${me(userId)}/ratings/${movieId}`, { rating, review });
export const deleteRating = (userId: number, movieId: number) =>
  call<void>("DELETE", `${me(userId)}/ratings/${movieId}`);

// Favorite genres, countries, streaming services, minimum rating and the movies loved during onboarding (movie_ids).
// PUT replaces all of them in one transaction.
export const getPreferences = (userId: number) => call<Preferences>("GET", `${me(userId)}/preferences`);
export const putPreferences = (userId: number, prefs: Preferences) =>
  call<Preferences>("PUT", `${me(userId)}/preferences`, prefs);
