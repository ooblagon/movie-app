import { getRecommendations } from "./api";
import { onWatchlist, session, type Session } from "./session";
import type { Movie, Taste } from "./types";

// "Tonight": the signed-in home shows one recommendation at a time, 5 per batch, instead of rows.
// This file picks the movies and turns a choice (save, not tonight, seen it) into session/API calls.

export const PICKS_PER_BATCH = 5;

// "I've seen it" asks Liked it / Not for me and stores it as stars, since the backend only has 1–5 ratings.
// The star scale (whole stars, half stars, or thumbs) is still an open team decision; change it here only.
export const THUMB_STARS = { up: 5, down: 1 } as const;

export type Choice = "saved" | "skipped" | "up" | "down";
export type Pick = { movie: Movie; reason: string };

// The reason line, labelled as honestly as the home rows were: a taste formed by rated movies names them;
// one formed only by favorite genres says so; no input at all is just popular.
function reasonFor(t: Taste) {
  if (t.because.length) return `Because you liked ${t.because.join(" and ")}`;
  return t.label === "Popular" ? "Popular right now" : `Popular in ${t.label}`;
}

// Fresh picks from the engine, skipping movies already shown this visit. Tastes take turns (best of each
// taste first, then the second best of each...), so two tastes like horror and romance alternate.
// The backend leaves out rated, saved, watched, loved and dismissed movies, and starts a new run when any
// of those changed, so asking again after a few choices gives picks that reflect them.
export async function nextPicks(userId: number, skip: Set<number>, count = PICKS_PER_BATCH): Promise<Pick[]> {
  const recs = await getRecommendations(userId);
  const out: Pick[] = [];
  const longest = Math.max(0, ...recs.tastes.map((t) => t.movies.length));
  for (let i = 0; i < longest && out.length < count; i++)
    for (const t of recs.tastes) {
      const m = t.movies[i];
      if (m && !skip.has(m.movie_id) && out.length < count) out.push({ movie: m, reason: reasonFor(t) });
    }
  return out;
}

// What the user has decided about a movie, read back from the session so it stays right if they change it
// somewhere else (My movies, the details page).
export function choiceOf(s: Session, movieId: number): Choice | null {
  const stars = s.ratings[movieId];
  if (stars !== undefined) return stars >= 3 ? "up" : "down";
  if (onWatchlist(s, movieId)) return "saved";
  if (s.dismissed.includes(movieId)) return "skipped";
  return null;
}

// Switch a movie from one choice to another (either may be null). Undoes the old one first, so changing
// your mind never leaves a movie both saved and dismissed. Each step is idempotent, so Undo can replay it.
export async function applyChoice(movieId: number, from: Choice | null, to: Choice | null) {
  if (from === to) return true;
  // Each step resolves false if the API refused it (lib/session.ts undoes it and shows the error); stop there.
  if (from === "saved" && !(await session.setOnWatchlist(movieId, false))) return false; // DELETE .../saved/:movie_id
  if (from === "skipped" && !(await session.setDismissed(movieId, false))) return false; // DELETE .../dismiss
  // "Haven't seen it after all": the rating goes too
  if ((from === "up" || from === "down") && !(await session.setWatched(movieId, false))) return false;

  if (to === "saved") return session.setOnWatchlist(movieId, true); // POST .../saved
  if (to === "skipped") return session.setDismissed(movieId, true); // POST .../dismiss
  if (to === "up" || to === "down") return session.rate(movieId, THUMB_STARS[to]); // PUT .../ratings/:movie_id
  return true;
}
