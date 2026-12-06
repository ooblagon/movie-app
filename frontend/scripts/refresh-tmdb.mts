// Rebuilds lib/tmdb-data.json from the TMDb API for every movie in lib/mock-catalog.ts.
//
//   npm run refresh:tmdb
//
// Needs TMDB_API_KEY in .env.local (get one at themoviedb.org → Settings → API).
// The JSON is committed, so the app works without a key; only this script needs it.

import { writeFile } from "node:fs/promises";
import { CATALOG, type CatalogEntry } from "../lib/mock-catalog.ts";

const API = "https://api.themoviedb.org/3";
const OUT = new URL("../lib/tmdb-data.json", import.meta.url);
const KEY = process.env.TMDB_API_KEY;

// TMDb genre names → ours. TV Movie is dropped.
const GENRE_NAMES: Record<string, string | null> = { "Science Fiction": "Sci-fi", "TV Movie": null };
const regionName = new Intl.DisplayNames(["en"], { type: "region" });

type Image = { file_path: string; iso_639_1: string | null; vote_average: number };
type Video = { key: string; site: string; type: string; official: boolean; name: string };
type TmdbMovie = {
  title: string;
  release_date: string;
  runtime: number;
  overview: string;
  genres: { name: string }[];
  origin_country?: string[];
  poster_path: string | null;
  backdrop_path: string | null;
  images: { backdrops: Image[]; logos: Image[] };
  videos: { results: Video[] };
  release_dates: { results: { iso_3166_1: string; release_dates: { type: number; release_date: string }[] }[] };
};

export type TmdbEntry = {
  tmdb_id: number;
  title: string;
  release_date: string;
  runtime_min: number | null;
  genres: string[];
  countries: string[];
  overview: string | null;
  poster_path: string | null;
  backdrop_path: string | null;
  logo_path: string | null;
  video_key: string | null;
};

async function get<T>(path: string, attempt = 1): Promise<T> {
  const res = await fetch(`${API}${path}${path.includes("?") ? "&" : "?"}api_key=${KEY}`);
  if (res.status === 429 && attempt <= 3) {
    await new Promise((r) => setTimeout(r, 1000 * attempt));
    return get(path, attempt + 1);
  }
  if (!res.ok) throw new Error(`TMDb ${res.status} for ${path}`);
  return res.json() as Promise<T>;
}

// First US cinema release, limited (type 2) or wide (type 3), since that's what our users would
// see; else TMDb's own date (usually the world premiere).
function releaseDate(m: TmdbMovie): string {
  const us = m.release_dates.results.find((r) => r.iso_3166_1 === "US")?.release_dates ?? [];
  const cinema = us.filter((d) => d.type === 2 || d.type === 3).map((d) => d.release_date.slice(0, 10)).sort();
  return cinema[0] ?? m.release_date;
}

const noText = (img: Image) => img.iso_639_1 === null || img.iso_639_1 === "xx";
const byVotes = (a: Image, b: Image) => b.vote_average - a.vote_average;

// Banner art: a backdrop without text baked in, so our logo can sit on it.
function backdrop(m: TmdbMovie): string | null {
  const clean = m.images.backdrops.filter(noText);
  if (clean.some((b) => b.file_path === m.backdrop_path)) return m.backdrop_path;
  return clean.sort(byVotes)[0]?.file_path ?? m.backdrop_path;
}

// Title art: English logo, PNG first (SVGs aren't served in resized sizes).
function logo(m: TmdbMovie): string | null {
  const en = m.images.logos.filter((l) => l.iso_639_1 === "en").sort(byVotes);
  return (en.find((l) => l.file_path.endsWith(".png")) ?? en[0])?.file_path ?? null;
}

// Some videos can't be played outside YouTube; oEmbed answers 401/403 for those.
async function embeddable(key: string): Promise<boolean> {
  const url = `https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${key}`;
  return (await fetch(url)).ok;
}

// Hover clip: the hand-picked one, else an official clip, else the official trailer, else any trailer.
async function video(m: TmdbMovie, entry: CatalogEntry): Promise<string | null> {
  if (entry.video) return entry.video;
  const yt = m.videos.results.filter((v) => v.site === "YouTube");
  const ranked = [
    ...yt.filter((v) => v.type === "Clip" && v.official),
    ...yt.filter((v) => v.type === "Trailer" && v.official),
    ...yt.filter((v) => v.type === "Trailer" && !v.official),
  ];
  for (const v of ranked) {
    if (await embeddable(v.key)) return v.key;
  }
  return null;
}

async function fetchMovie(entry: CatalogEntry): Promise<TmdbEntry> {
  const m = await get<TmdbMovie>(
    `/movie/${entry.tmdb_id}?language=en-US&append_to_response=images,videos,release_dates&include_image_language=en,null`,
  );
  return {
    tmdb_id: entry.tmdb_id,
    title: m.title,
    release_date: releaseDate(m),
    runtime_min: m.runtime || null, // 0 = not announced yet
    genres: m.genres
      .map((g) => (g.name in GENRE_NAMES ? GENRE_NAMES[g.name] : g.name))
      .filter((g): g is string => g !== null)
      .slice(0, 3),
    countries: (m.origin_country ?? []).map((code) => regionName.of(code) ?? code),
    overview: m.overview || null,
    poster_path: m.poster_path,
    backdrop_path: backdrop(m),
    logo_path: logo(m),
    video_key: await video(m, entry),
  };
}

async function main() {
  if (!KEY) {
    console.error("TMDB_API_KEY is missing. Put it in frontend/.env.local.");
    process.exit(1);
  }
  const movies: Record<number, TmdbEntry> = {};
  for (const entry of CATALOG) {
    // One at a time: TMDb rate-limits bursts.
    const movie = await fetchMovie(entry);
    movies[entry.movie_id] = movie;
    const missing = (["backdrop_path", "logo_path", "video_key"] as const).filter((k) => !movie[k]);
    console.log(`✓ ${movie.title}${missing.length ? `  (no ${missing.join(", ")})` : ""}`);
  }
  const data = { generated_at: new Date().toISOString().slice(0, 10), movies };
  await writeFile(OUT, JSON.stringify(data, null, 2) + "\n");
  console.log(`\nWrote ${CATALOG.length} movies to lib/tmdb-data.json`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
