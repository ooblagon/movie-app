import { MOCK_TODAY, MOVIES } from "./mock-data";
import type { Movie } from "./types";

// Every backend call goes through this file. Right now each function reads mock data;
// when the Python API is ready, replace the bodies with fetch(`${API_URL}/api/...`).

const isReleased = (m: Movie) => m.release_date <= MOCK_TODAY;

export async function getTrending(limit = 6): Promise<Movie[]> {
  return MOVIES.filter(isReleased)
    .sort((a, b) => b.rating_count - a.rating_count)
    .slice(0, limit);
}

export async function getUpcoming(limit?: number): Promise<Movie[]> {
  const upcoming = MOVIES.filter((m) => !isReleased(m)).sort((a, b) =>
    a.release_date.localeCompare(b.release_date),
  );
  return limit ? upcoming.slice(0, limit) : upcoming;
}

export async function getRecommendations(limit = 12): Promise<Movie[]> {
  // Placeholder ranking until the recommender exists: best IMDb scores first.
  return MOVIES.filter(isReleased)
    .sort((a, b) => (b.imdb_rating ?? 0) - (a.imdb_rating ?? 0))
    .slice(0, limit);
}

export async function getMovie(id: number): Promise<Movie | null> {
  return MOVIES.find((m) => m.movie_id === id) ?? null;
}

export async function getSimilar(id: number, limit = 6): Promise<Movie[]> {
  // Placeholder: released movies that share the most genres.
  const movie = MOVIES.find((m) => m.movie_id === id);
  if (!movie) return [];
  const shared = (m: Movie) => m.genres.filter((g) => movie.genres.includes(g)).length;
  return MOVIES.filter((m) => m.movie_id !== id && isReleased(m) && shared(m) > 0)
    .sort((a, b) => shared(b) - shared(a) || (b.imdb_rating ?? 0) - (a.imdb_rating ?? 0))
    .slice(0, limit);
}
