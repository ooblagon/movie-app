"use client";

import { useMemo } from "react";
import { FeaturedCarousel } from "@/components/FeaturedCarousel";
import { MovieRow } from "@/components/MovieRow";
import { getRecommendations } from "@/lib/api";
import { useSession } from "@/lib/session";
import type { Movie, Taste } from "@/lib/types";

type Props = {
  trending: Movie[];
  upcoming: Movie[];
};

const FEATURED = 5;

// /browse, everything at once (Home shows one pick at a time and links here with "Browse everything instead").
// The engine's tastes: each taste is a row, labelled honestly: "Because you liked X" once rated movies formed
// it, "Popular in Sci-fi" while only favorite genres did (the cold start). AuthGate only shows this signed in.
export function HomeContent({ trending, upcoming }: Props) {
  const s = useSession();

  // Only in the browser, once the session is read (never during prerender).
  const recs = useMemo(
    () =>
      s.user
        ? getRecommendations({
            ratings: s.ratings,
            saved: s.watchlist,
            watched: s.watched,
            dismissed: s.dismissed,
            favoriteGenres: s.favoriteGenres,
          })
        : null,
    [s.user, s.ratings, s.watchlist, s.watched, s.dismissed, s.favoriteGenres],
  );
  const tastes = useMemo(() => recs?.tastes ?? [], [recs]);

  // Banner: each taste's best pick in turn, so every taste gets a slide.
  const featured = useMemo(() => {
    const out: Movie[] = [];
    for (let i = 0; out.length < FEATURED && tastes.some((t) => t.movies[i]); i++)
      for (const t of tastes) if (t.movies[i] && out.length < FEATURED) out.push(t.movies[i]);
    return out;
  }, [tastes]);
  const inBanner = new Set(featured.map((m) => m.movie_id));
  const personal = tastes.some((t) => t.because.length);
  const cold = tastes.every((t) => t.label === "Popular");

  return (
    <div className="page-x pb-16">
      {featured.length > 0 && (
        <FeaturedCarousel
          movies={featured}
          label={personal ? "Top pick for you" : cold ? "Popular right now" : "Popular in your genres"}
        />
      )}

      {tastes.map((t) => {
        const movies = t.movies.filter((m) => !inBanner.has(m.movie_id));
        return movies.length ? (
          <MovieRow key={t.taste_no} title={rowTitle(t)} href="/recommendations" movies={movies} />
        ) : null;
      })}
      <MovieRow title="Trending this week" href="/search?sort=trending" movies={trending} />
      <MovieRow title="Coming soon in your genres" href="/upcoming" movies={upcoming} />
    </div>
  );
}

function rowTitle(t: Taste) {
  if (t.because.length) return `Because you liked ${t.because.join(" and ")}`;
  return t.label === "Popular" ? "Popular picks" : `Popular in ${t.label}`;
}
