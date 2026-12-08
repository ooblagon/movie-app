import { GENRES, MOCK_TODAY, MOVIES } from "./mock-data";
import { recommend, type EngineInput } from "./mock-engine";
import { DEMO_USERS } from "./mock-users";
import { session } from "./session";
import type { Movie, Recommendations, User } from "./types";

// Every backend call goes through this file. Right now each function reads mock data;
// when the Python API is ready, replace the bodies with fetch(`${API_URL}/api/...`).

// A non-2xx answer from the API. `message` is the text to show the user.
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

// Usernames: 3-30 letters, digits or underscores (the backend checks the same and answers 422).
export const USERNAME = /^[A-Za-z0-9_]{3,30}$/;

// Real API: GET /api/users. Mock: the seeded demo users plus anyone who signed up on this browser.
export async function listUsers(): Promise<User[]> {
  const demo = DEMO_USERS.map(({ user_id, username }) => ({ user_id, username }));
  const local = session.accounts().filter((a) => !demo.some((d) => d.user_id === a.user_id));
  return [...demo, ...local];
}

const findUser = async (username: string) =>
  (await listUsers()).find((u) => u.username.toLowerCase() === username.toLowerCase());

// Sign up. Real API: POST /api/users {username} -> 201 {user_id, username}, 409 if the name is taken.
// Username only: there are no passwords anywhere (backend contract).
export async function signUp(username: string): Promise<User> {
  if (await findUser(username)) throw new ApiError(409, "That username's taken");
  const ids = (await listUsers()).map((u) => u.user_id);
  const user = { user_id: Math.max(99, ...ids) + 1, username };
  session.signUp(user);
  return user;
}

// Log in. Real API: POST /api/login {username} -> {user_id, username}, 404 if no such user.
export async function logIn(username: string): Promise<User> {
  const user = await findUser(username);
  if (!user) throw new ApiError(404, "No account with that name");
  session.signIn(user);
  return user;
}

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

// Real API: GET /api/users/:id/recommendations (the backend reads the user's ratings, saved, watched and
// preferences itself). The mock runs a copy of the engine on the browser session instead.
export function getRecommendations(user: EngineInput): Recommendations {
  return recommend(MOVIES, GENRES, user, MOCK_TODAY);
}

// "Not tonight" on a pick. Real API: POST /api/users/:id/recommendations/:movie_id/dismiss (204). The engine
// then leaves the movie out of every later run. Mock: kept in the browser session.
export async function dismissRecommendation(userId: number, movieId: number): Promise<void> {
  void userId;
  session.setDismissed(movieId, true);
}

// Changing your mind about a "Not tonight" (Undo, or picking Save on a skipped movie).
// PROPOSED, the backend doesn't have this yet: e.g. DELETE /api/users/:id/recommendations/:movie_id/dismiss
// (204), which clears `recommendation.dismissed` for that user and movie. Until it exists this is mock only.
export async function undismissRecommendation(userId: number, movieId: number): Promise<void> {
  void userId;
  session.setDismissed(movieId, false);
}

// Onboarding poster wall: the most popular released movies, the same for everyone. Popular titles are the
// ones people have seen (Rashid et al., docs/research/cold-start-onboarding.md §2).
// Real API: GET /api/movies/trending?limit=20
export function getOnboardingMovies(limit = 20): Movie[] {
  return MOVIES.filter(isReleased)
    .sort((a, b) => b.rating_count - a.rating_count)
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
