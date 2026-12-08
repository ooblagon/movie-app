import type { Movie, Recommendations } from "./types";

// A small TypeScript copy of the backend's engine (movierec/engine/algorithm.py, spec in the backend's
// CLAUDE.md "Recommendation engine") so the mock behaves like the real API: same signals, same weights,
// same taste grouping. Delete it once GET /api/users/:id/recommendations is wired up.
//
// Differences: the mock has no TMDb votes, so quality uses the IMDb score, and there's no vote floor.

export type EngineInput = {
  ratings: Record<number, number>; // movie_id -> 1–5
  saved: number[]; // the watchlist
  watched: number[]; // proposed: excluded from candidates, no weight
  dismissed?: number[]; // turned-down recommendations: excluded from candidates, no weight
  favoriteGenres: string[];
};

const CFG = {
  tau: 0.5, // cosine needed to join or merge tastes
  minTasteWeight: 1.5,
  maxTastes: 5,
  minSimilarity: 0.2,
  beta: 0.5, // dislike penalty
  lam: 0.15, // quality weight
  savedWeight: 0.5,
  prefWeight: 1.5,
  prefUntilRatings: 10, // favorite genres only count while the user has fewer ratings than this
};

type Vec = number[];
type Key = `m${number}` | `g${string}`;
type Signal = { key: Key; vec: Vec; w: number };
type TasteGroup = { vec: Vec; weight: number; members: { key: Key; w: number }[] };

const dot = (a: Vec, b: Vec) => a.reduce((s, x, i) => s + x * b[i], 0);
const norm = (a: Vec) => Math.sqrt(dot(a, a));
const add = (a: Vec, b: Vec, w = 1) => a.map((x, i) => x + w * b[i]);
const cos = (a: Vec, b: Vec) => (norm(a) && norm(b) ? dot(a, b) / (norm(a) * norm(b)) : 0);
const unit = (a: Vec) => (norm(a) ? a.map((x) => x / norm(a)) : a);

export function recommend(movies: Movie[], genres: string[], user: EngineInput, today: string): Recommendations {
  // Movie vectors: multi-hot genres times IDF, scaled to length 1.
  const df = genres.map((g) => movies.filter((m) => m.genres.includes(g)).length);
  const n = movies.filter((m) => m.genres.length).length;
  const idf = df.map((d) => Math.log((1 + n) / (1 + d)) + 1);
  const X = new Map(movies.map((m) => [m.movie_id, unit(genres.map((g, i) => (m.genres.includes(g) ? idf[i] : 0)))]));
  const byId = new Map(movies.map((m) => [m.movie_id, m]));
  const quality = (m: Movie) => (m.imdb_rating ?? 0) / 10;

  // Signals: a rating overrides saving; favorite genres count until the user has rated enough.
  const weights = new Map<Key, number>();
  for (const [id, stars] of Object.entries(user.ratings)) weights.set(`m${Number(id)}`, (stars - 3) / 2);
  for (const id of user.saved) if (!weights.has(`m${id}`)) weights.set(`m${id}`, CFG.savedWeight);
  const signals: Signal[] = [];
  for (const [key, w] of weights) {
    const vec = X.get(Number(key.slice(1)));
    if (w !== 0 && vec && norm(vec)) signals.push({ key, vec, w });
  }
  if (Object.keys(user.ratings).length < CFG.prefUntilRatings) {
    for (const g of user.favoriteGenres) {
      const i = genres.indexOf(g);
      if (i >= 0) signals.push({ key: `g${g}`, vec: genres.map((_, j) => (j === i ? 1 : 0)), w: CFG.prefWeight });
    }
  }

  const excluded = new Set([
    ...Object.keys(user.ratings).map(Number),
    ...user.saved,
    ...user.watched,
    ...(user.dismissed ?? []),
  ]);
  const avail = new Set(
    movies.filter((m) => m.release_date <= today && m.genres.length && !excluded.has(m.movie_id)).map((m) => m.movie_id),
  );
  const run = { run_id: 1, created_at: new Date().toISOString() };

  const tastes = tasteGroups(signals);
  if (!tastes.length) {
    const picks = [...avail].map((id) => byId.get(id)!).sort((a, b) => quality(b) - quality(a));
    return { ...run, tastes: [{ taste_no: 1, label: "Popular", because: [], movies: picks.map((m) => ({ ...m, score: quality(m) })) }] };
  }

  const T = tastes.map((t) => unit(t.vec));
  const dislike = signals.filter((s) => s.w < 0).reduce((d, s) => add(d, s.vec, -s.w), genres.map(() => 0));
  const score = (id: number, k: number) => {
    const x = X.get(id)!;
    const penalty = norm(dislike) ? CFG.beta * Math.max(dot(x, unit(dislike)), 0) : 0;
    return dot(x, T[k]) - penalty + CFG.lam * quality(byId.get(id)!);
  };

  const picks: number[][] = tastes.map(() => []);
  const take = (k: number, count: number) => {
    const rows = [...avail]
      .filter((id) => dot(X.get(id)!, T[k]) >= CFG.minSimilarity)
      .sort((a, b) => score(b, k) - score(a, k) || a - b)
      .slice(0, count);
    rows.forEach((id) => avail.delete(id));
    picks[k].push(...rows);
    return rows.length;
  };
  const slots = avail.size;
  const base = Math.floor(slots / tastes.length);
  const extra = slots % tastes.length;
  tastes.forEach((_, k) => take(k, base + (k < extra ? 1 : 0)));
  let leftover = slots - picks.flat().length;
  for (let k = 0; k < tastes.length && leftover > 0; k++) leftover -= take(k, leftover);

  return {
    ...run,
    tastes: tastes.map((t, k) => ({
      taste_no: k + 1,
      label: label(t.vec, genres),
      because: t.members
        .filter((m) => m.key.startsWith("m"))
        .sort((a, b) => b.w - a.w)
        .slice(0, 2)
        .map((m) => byId.get(Number(m.key.slice(1)))!.title),
      movies: picks[k].map((id) => ({ ...byId.get(id)!, score: score(id, k) })),
    })),
  };
}

// Group positive signals into tastes by direction, strongest first; merge tastes that converged; keep the heaviest.
function tasteGroups(signals: Signal[]): TasteGroup[] {
  const tastes: TasteGroup[] = [];
  const positive = signals.filter((s) => s.w > 0).sort((a, b) => b.w - a.w || a.key.localeCompare(b.key));
  for (const { key, vec, w } of positive) {
    const sims = tastes.map((t) => cos(vec, t.vec));
    const best = sims.length ? sims.indexOf(Math.max(...sims)) : -1;
    if (best >= 0 && sims[best] >= CFG.tau) {
      tastes[best] = { vec: add(tastes[best].vec, vec, w), weight: tastes[best].weight + w, members: [...tastes[best].members, { key, w }] };
    } else tastes.push({ vec: vec.map((x) => x * w), weight: w, members: [{ key, w }] });
  }
  for (let merged = true; merged; ) {
    merged = false;
    outer: for (let i = 0; i < tastes.length; i++)
      for (let j = i + 1; j < tastes.length; j++)
        if (cos(tastes[i].vec, tastes[j].vec) >= CFG.tau) {
          const [b] = tastes.splice(j, 1);
          tastes[i] = { vec: add(tastes[i].vec, b.vec), weight: tastes[i].weight + b.weight, members: [...tastes[i].members, ...b.members] };
          merged = true;
          break outer;
        }
  }
  tastes.sort((a, b) => b.weight - a.weight);
  const kept = tastes.filter((t) => t.weight >= CFG.minTasteWeight).slice(0, CFG.maxTastes);
  return kept.length ? kept : tastes.slice(0, 1);
}

// Genres carrying at least half of the taste's largest weight, e.g. "Horror · Sci-fi".
function label(vec: Vec, genres: string[]) {
  const order = vec.map((_, i) => i).sort((a, b) => vec[b] - vec[a]);
  return order
    .slice(0, 3)
    .filter((i) => vec[i] >= 0.5 * vec[order[0]])
    .map((i) => genres[i])
    .join(" · ");
}
