import type { Movie } from "./types";
import { CATALOG } from "./mock-catalog";
import tmdb from "./tmdb-data.json";

// Stand-in data until the Python backend is ready.
// - lib/mock-catalog.ts: which movies exist, plus our own fields (IMDb score, community ratings).
// - lib/tmdb-data.json: everything from TMDb (title, date, plot, images, clip). Rebuild it with
//   `npm run refresh:tmdb` (needs TMDB_API_KEY in .env.local).

// "Today" in the mock world, so released vs. upcoming stays stable. The backend decides this later.
export const MOCK_TODAY = "2026-12-05";

// TMDb's movie genres ("Science Fiction" shortened, "TV Movie" left out).
export const GENRES = [
  "Action",
  "Adventure",
  "Animation",
  "Comedy",
  "Crime",
  "Documentary",
  "Drama",
  "Family",
  "Fantasy",
  "History",
  "Horror",
  "Music",
  "Mystery",
  "Romance",
  "Sci-fi",
  "Thriller",
  "War",
  "Western",
];

const fromTmdb: Record<string, Omit<Movie, "movie_id" | "imdb_rating" | "avg_rating" | "rating_count">> =
  tmdb.movies;

export const MOVIES: Movie[] = CATALOG.flatMap(({ movie_id, imdb_rating, avg_rating, rating_count }) => {
  const t = fromTmdb[movie_id];
  if (!t) {
    console.warn(`Movie ${movie_id} has no TMDb data yet. Run npm run refresh:tmdb.`);
    return [];
  }
  return [{ ...t, movie_id, imdb_rating, avg_rating, rating_count }];
});
