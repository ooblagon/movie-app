// The movies in the mock world, and the data TMDb can't give us.
// Everything else (title, date, runtime, genres, countries, overview, images, clip) comes from
// lib/tmdb-data.json, which `npm run refresh:tmdb` builds from the TMDb API.
//
// To add a movie: add a line here with its TMDb id (the number in its themoviedb.org URL),
// then run `npm run refresh:tmdb`.
//
// No imports here: scripts/refresh-tmdb.ts reads this file directly with Node.

export type CatalogEntry = {
  movie_id: number; // our id
  tmdb_id: number;
  imdb_rating: number | null; // from OMDb later; null for upcoming movies
  avg_rating: number | null; // made-up community average (1–5) until real users rate
  rating_count: number;
  // YouTube key picked by hand, when TMDb's first "Clip" isn't a real scene (or a better one exists).
  // Without it the script picks one: an official clip, else the official trailer.
  video?: string;
};

export const CATALOG: CatalogEntry[] = [
  { movie_id: 1, tmdb_id: 693134, imdb_rating: 8.5, avg_rating: 4.3, rating_count: 128, video: "WXFHNM-RuG8" }, // Dune: Part Two
  { movie_id: 2, tmdb_id: 872585, imdb_rating: 8.3, avg_rating: 4.4, rating_count: 211, video: "sOsIKu2VAkM" }, // Oppenheimer
  { movie_id: 3, tmdb_id: 346698, imdb_rating: 6.8, avg_rating: 3.6, rating_count: 174, video: "ijjz89vLvwU" }, // Barbie
  { movie_id: 4, tmdb_id: 666277, imdb_rating: 7.8, avg_rating: 4.1, rating_count: 63, video: "Ztz4e9Wrf-E" }, // Past Lives
  { movie_id: 5, tmdb_id: 569094, imdb_rating: 8.5, avg_rating: 4.6, rating_count: 190, video: "MokxwHbscQ8" }, // Spider-Man: Across the Spider-Verse
  { movie_id: 6, tmdb_id: 496243, imdb_rating: 8.5, avg_rating: 4.7, rating_count: 302, video: "ZNFdGfouBh0" }, // Parasite
  { movie_id: 7, tmdb_id: 545611, imdb_rating: 7.8, avg_rating: 4.2, rating_count: 155, video: "osBAPfCAPT8" }, // Everything Everywhere All at Once
  { movie_id: 8, tmdb_id: 840430, imdb_rating: 7.9, avg_rating: 4.0, rating_count: 58, video: "wN9Lx3AiQ-c" }, // The Holdovers
  { movie_id: 9, tmdb_id: 940721, imdb_rating: 7.7, avg_rating: 4.3, rating_count: 97, video: "r7DqccP1Q_4" }, // Godzilla Minus One
  { movie_id: 10, tmdb_id: 915935, imdb_rating: 7.7, avg_rating: 3.9, rating_count: 44, video: "_4tp7QLgUZ0" }, // Anatomy of a Fall
  { movie_id: 11, tmdb_id: 1008042, imdb_rating: 7.1, avg_rating: 3.7, rating_count: 39, video: "x_TSgCjSoOQ" }, // Talk to Me
  { movie_id: 12, tmdb_id: 603692, imdb_rating: 7.6, avg_rating: 4.0, rating_count: 121, video: "qEVUtrk8_B4" }, // John Wick: Chapter 4
  { movie_id: 13, tmdb_id: 508883, imdb_rating: 7.4, avg_rating: 4.1, rating_count: 72, video: "YU5eVD0J3_A" }, // The Boy and the Heron
  { movie_id: 14, tmdb_id: 792307, imdb_rating: 7.8, avg_rating: 3.8, rating_count: 88, video: "0H-u_MFnK5E" }, // Poor Things
  { movie_id: 15, tmdb_id: 546554, imdb_rating: 7.9, avg_rating: 4.2, rating_count: 240, video: "Y59p_5p4wMg" }, // Knives Out
  { movie_id: 16, tmdb_id: 419430, imdb_rating: 7.8, avg_rating: 4.3, rating_count: 260, video: "-LRimMfbrjs" }, // Get Out
  // Upcoming (after MOCK_TODAY)
  { movie_id: 17, tmdb_id: 1003596, imdb_rating: null, avg_rating: null, rating_count: 0, video: "irVNGjRFZGk" }, // Avengers: Doomsday
  { movie_id: 18, tmdb_id: 1170608, imdb_rating: null, avg_rating: null, rating_count: 0, video: "NdvqHc56lE0" }, // Dune: Part Three
  { movie_id: 19, tmdb_id: 1260649, imdb_rating: null, avg_rating: null, rating_count: 0, video: "zhApeaHMvfs" }, // Jumanji: Open World
  { movie_id: 20, tmdb_id: 1300926, imdb_rating: null, avg_rating: null, rating_count: 0, video: "a9DB_aUMzME" }, // The Angry Birds Movie 3
  { movie_id: 21, tmdb_id: 1421903, imdb_rating: null, avg_rating: null, rating_count: 0, video: "cmjpadVj-Vk" }, // Werwulf
  { movie_id: 22, tmdb_id: 1372443, imdb_rating: null, avg_rating: null, rating_count: 0, video: "cwVE1qf6Ixs" }, // Mr. Irrelevant
];
