"use client";

import { useEffect, useMemo, useState } from "react";
import { FeaturedCarousel } from "@/components/FeaturedCarousel";
import { MovieRow } from "@/components/MovieRow";
import { getMyUpcoming, getRecommendations, getTrending } from "@/lib/api";
import { useSession } from "@/lib/session";
import type { Movie, Recommendations, Taste } from "@/lib/types";

const FEATURED = 5;

type Rows = { recs: Recommendations; trending: Movie[]; upcoming: Movie[] };

// /browse, everything at once (Home shows one pick at a time and links here with "Browse everything instead").
// The engine's tastes: each taste is a row, labelled honestly: "Because you liked X" once rated movies formed
// it, "Popular in Sci-fi" while only favorite genres did (the cold start). AuthGate only shows this signed in.
export function HomeContent() {
  const s = useSession();
  const userId = s.user?.user_id;
  const [rows, setRows] = useState<Rows | null>(null);
  const [error, setError] = useState(false);

  // Fetched in the browser once it knows who's signed in, and again after every change (version): the
  // backend starts a fresh run when the user's taste changed, so the rows follow ratings and saves.
  useEffect(() => {
    if (!userId) return;
    let live = true;
    Promise.all([getRecommendations(userId), getTrending(10), getMyUpcoming(userId, 6)]).then(
      ([recs, trending, upcoming]) => {
        if (!live) return;
        setRows({ recs, trending, upcoming });
        setError(false);
      },
      () => live && setError(true),
    );
    return () => {
      live = false;
    };
  }, [userId, s.version]);
  const tastes = useMemo(() => rows?.recs.tastes ?? [], [rows]);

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

  if (error && !rows)
    return <p className="page-x py-24 text-center text-muted">Couldn&apos;t load movies. Check that the API is running, then reload.</p>;
  if (!rows) return <div role="status" aria-label="Loading" className="page-x py-24" />;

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
      <MovieRow title="Trending this week" href="/search?sort=trending" movies={rows.trending} />
      <MovieRow title="Coming soon in your genres" href="/upcoming" movies={rows.upcoming} />
    </div>
  );
}

function rowTitle(t: Taste) {
  if (t.because.length) return `Because you liked ${t.because.join(" and ")}`;
  return t.label === "Popular" ? "Popular picks" : `Popular in ${t.label}`;
}
