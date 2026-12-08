"use client";

import { useEffect, useRef, useState } from "react";
import { MOCK_TODAY } from "./mock-data";
import { isWatched, onWatchlist, session, useSession } from "./session";
import type { Movie } from "./types";

const ARM_MS = 3000;

// Watchlist, Watched and rating for one movie, shared by the card, hover card, details page and My movies.
// Upcoming movies can go on the watchlist but can't be watched or rated
// (the backend returns 400 for those).
//
// Un-watching a rated movie also deletes the rating, so it takes two clicks: the first "arms" the
// button for a few seconds (callers show "Click again to remove your rating"), the second confirms.
export function useMovieActions(movie: Movie) {
  const s = useSession();
  const id = movie.movie_id;
  const watched = isWatched(s, id);
  const rating = s.ratings[id] ?? null;
  const [armed, setArmed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  return {
    ready: s.ready,
    released: movie.release_date <= MOCK_TODAY,
    onList: onWatchlist(s, id),
    watched,
    rating,
    review: s.reviews[id] ?? null,
    armed,
    toggleWatchlist() {
      session.toggleWatchlist(id);
    },
    toggleWatched() {
      if (!watched) return session.setWatched(id, true);
      if (rating !== null && !armed) {
        setArmed(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setArmed(false), ARM_MS);
        return;
      }
      clearTimeout(timer.current);
      setArmed(false);
      session.setWatched(id, false);
    },
    rate(value: number | null) {
      session.rate(id, value);
    },
  };
}
