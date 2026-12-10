// Shapes shared with the Python backend. Field names match the ER diagram.

export type Movie = {
  movie_id: number;
  tmdb_id: number | null;
  title: string;
  release_date: string | null; // "2024-03-01", or null when TMDb has no date
  is_released: boolean; // out today or earlier (the backend decides, with MySQL's CURDATE())
  runtime_min: number | null;
  imdb_rating: number | null;
  genres: string[];
  countries: string[]; // production countries, full names
  poster_path: string | null; // TMDb path, 2:3 portrait, e.g. "/1E5baAaEse26fej7uHcjOgEE2t2.jpg"
  backdrop_path: string | null; // TMDb path, 16:9 landscape, for the featured banner
  logo_path: string | null; // TMDb path, transparent PNG title art (any shape), for the banner title
  video_key: string | null; // YouTube key for the hover preview: a scene clip if there is one, else the trailer
  overview: string | null; // plot summary
  avg_rating: number | null; // our users' 1–5 average
  rating_count: number;
  providers: string[]; // US subscription streaming services that carry it (names, as in GET /api/providers)
  vote_average?: number; // TMDb's 0-10 average
  vote_count?: number;
  // With a login token, the signed-in user's own state (null/false without one):
  user_stars?: number | null;
  is_saved?: boolean; // on the watchlist
  is_watched?: boolean;
};

export type User = {
  user_id: number;
  username: string;
};

// POST /api/login and POST /api/users. Send the token back as `Authorization: Bearer <token>`.
export type LoggedIn = User & { token: string };

export type Genre = { genre_id: number; name: string };

// GET /api/providers: US subscription streaming services that carry at least one movie, most movies first.
// Empty until the team imports the provider data (the backend's scripts/import_providers.py).
export type Provider = { provider_id: number; name: string; logo_path: string | null; movie_count: number };

// GET/PUT /api/users/:id/preferences. movie_ids = the movies loved during onboarding.
export type Preferences = {
  genre_ids: number[];
  country_codes: string[];
  movie_ids: number[];
  provider_ids: number[]; // the streaming services the user has (recommendations stick to them)
  min_rating: number | null;
};

// GET /api/users/:id/ratings: the movie plus the user's rating.
export type RatedMovie = Movie & { rating: number; review: string | null; updated_at: string };

// GET /api/users/:id/recommendations. The engine groups picks into "tastes"; each becomes a home row.
// `because` lists up to two titles that formed the taste (empty when only favorite genres did).
export type Taste = {
  taste_no: number;
  label: string; // the taste's main genres, e.g. "Horror · Sci-fi"
  because: string[];
  movies: (Movie & { score: number })[];
};

export type Recommendations = {
  run_id: number;
  created_at: string;
  tastes: Taste[];
};

export type Rating = {
  movie_id: number;
  rating: number; // 1–5
  review: string | null;
  updated_at: string;
};
