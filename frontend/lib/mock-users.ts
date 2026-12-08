import { MOVIES } from "./mock-data";

// The backend seeds fake users (usernames start with fake_, see the backend's CLAUDE.md "Seed data") so demos
// have data. These mirror the named demo users on the small mock catalog. Delete once GET /api/users and the
// user's lists come from the API.

export type DemoUser = {
  user_id: number;
  username: string;
  ratings: Record<number, number>;
  watchlist: number[];
  favoriteGenres: string[];
};

const id = (title: string) => {
  const m = MOVIES.find((x) => x.title === title);
  if (!m) throw new Error(`Mock catalog has no "${title}"`);
  return m.movie_id;
};
const rated = (pairs: [string, number][]) => Object.fromEntries(pairs.map(([t, stars]) => [id(t), stars]));

export const DEMO_USERS: DemoUser[] = [
  {
    // Two separate tastes: horror and romance.
    user_id: 1,
    username: "fake_horror_romance",
    ratings: rated([["Get Out", 5], ["Talk to Me", 5], ["Past Lives", 5], ["Barbie", 2]]),
    watchlist: [],
    favoriteGenres: ["Horror", "Romance"],
  },
  {
    // One taste: sci-fi.
    user_id: 2,
    username: "fake_scifi_fan",
    ratings: rated([["Dune: Part Two", 5], ["Everything Everywhere All at Once", 5], ["The Holdovers", 2]]),
    watchlist: [],
    favoriteGenres: ["Sci-fi"],
  },
  {
    // The cold start: favorite genres only, no ratings.
    user_id: 3,
    username: "fake_new_user",
    ratings: {},
    watchlist: [],
    favoriteGenres: ["Comedy", "Drama"],
  },
];
