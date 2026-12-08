import type { Movie } from "@/lib/types";
import { MovieCard } from "./MovieCard";

// Wrapping grid for full pages (Watchlist, Search, Recommendations).
// data-hover-bounds: hover cards at the edges grow inward (see HoverCard).
export function MovieGrid({ movies }: { movies: Movie[] }) {
  return (
    <div data-hover-bounds className="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
      {movies.map((m) => (
        <MovieCard key={m.movie_id} movie={m} />
      ))}
    </div>
  );
}
