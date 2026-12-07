"use client";

import { FeaturedCarousel, SLIDE_HEIGHT } from "@/components/FeaturedCarousel";
import { MovieRow } from "@/components/MovieRow";
import { useSession } from "@/lib/session";
import type { Movie } from "@/lib/types";

type Props = { trending: Movie[]; upcoming: Movie[]; recommended: Movie[] };

const FEATURED = 5;

// Guests: pitch slide + top trending in the banner. Signed in: top recommendations in the banner.
export function HomeContent({ trending, upcoming, recommended }: Props) {
  const { ready, user } = useSession();

  return (
    <div className="page-x pb-16">
      {!ready ? (
        <div className={`mt-4 animate-pulse rounded-2xl bg-surface sm:mt-6 ${SLIDE_HEIGHT}`} />
      ) : user ? (
        <FeaturedCarousel key="user" movies={recommended.slice(0, FEATURED)} label="Top pick for you" />
      ) : (
        <FeaturedCarousel key="guest" movies={trending.slice(0, FEATURED - 1)} label="Trending now" pitch />
      )}

      {user && (
        <MovieRow title="More picks for you" href="/recommendations" movies={recommended.slice(FEATURED)} />
      )}
      <MovieRow title="Trending this week" href="/search?sort=trending" movies={trending} />
      <MovieRow
        title={user ? "Coming soon in your genres" : "Coming soon"}
        href="/upcoming"
        movies={upcoming}
      />
    </div>
  );
}
