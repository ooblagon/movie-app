// Shapes shared with the Python backend. Field names match the ER diagram.

export type Movie = {
  movie_id: number;
  tmdb_id: number | null;
  title: string;
  release_date: string; // "2024-03-01"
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
};

export type User = {
  user_id: number;
  username: string;
};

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
