"""
import_tmdb.py: download movies from TMDb and save them as CSVs in data/.

Run from the repo folder:
    pip install requests python-dotenv
    python scripts/import_tmdb.py

Needs TMDB_TOKEN (the API Read Access Token) in .env.
Writes one file per table, data/<table>.csv.gz, with a header row of the
exact column names from db/01_schema.sql. An empty cell means NULL.
"""
import csv
import gzip
import os
import time
from datetime import date
from pathlib import Path

import requests
from dotenv import load_dotenv

# ---- Settings --------------------------------------------------------------
POPULAR_COUNT = 2000     # released movies, most popular first
UPCOMING_COUNT = 200     # unreleased movies, for the Upcoming list
MIN_VOTES = 200          # released movies need this many votes (well-known only)

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
API = "https://api.themoviedb.org/3"

load_dotenv(ROOT / ".env")
TOKEN = os.environ.get("TMDB_TOKEN")
if not TOKEN:
    raise SystemExit("TMDB_TOKEN is missing. Add it to the .env file in the repo folder.")

session = requests.Session()
session.headers["Authorization"] = f"Bearer {TOKEN}"


# ---- Talking to TMDb -------------------------------------------------------
_last_call = 0.0

def get(path, **params):
    """One GET request. Stays under TMDb's rate limit and retries when told to slow down."""
    global _last_call
    for attempt in range(5):
        wait = 0.035 - (time.time() - _last_call)   # about 28 requests per second
        if wait > 0:
            time.sleep(wait)
        _last_call = time.time()
        r = session.get(API + path, params=params, timeout=20)
        if r.status_code == 429:                    # too many requests: pause, then retry
            time.sleep(int(r.headers.get("Retry-After", 2)))
            continue
        if r.status_code >= 500:                    # TMDb hiccup: retry
            time.sleep(2)
            continue
        r.raise_for_status()
        return r.json()
    raise RuntimeError(f"TMDb kept failing for {path}")


# ---- Cleaning: what to store -----------------------------------------------
# The database stores one value per column, so the import decides which image,
# clip and date to keep. Showing them (URLs, sizes, fallbacks, playback) is the
# frontend's job.

def blank_to_none(value):
    """TMDb uses "" for missing text and 0 for missing runtime. Store NULL instead."""
    return None if value in ("", 0, None) else value


def by_votes(images):
    """Most-liked images first."""
    return sorted(images, key=lambda img: img.get("vote_average") or 0, reverse=True)


def pick_backdrop(m):
    """A backdrop with no words on it, since the frontend puts the title logo on top."""
    default = m.get("backdrop_path")
    clean = [b for b in m.get("images", {}).get("backdrops", [])
             if b.get("iso_639_1") in (None, "xx")]          # no language = no text
    if any(b["file_path"] == default for b in clean):
        return default
    best = by_votes(clean)
    return best[0]["file_path"] if best else blank_to_none(default)


def pick_logo(m):
    """The most-liked English title logo, PNG first."""
    english = by_votes([l for l in m.get("images", {}).get("logos", [])
                        if l.get("iso_639_1") == "en"])
    png = [l for l in english if l["file_path"].endswith(".png")]
    pick = png or english
    return pick[0]["file_path"] if pick else None


def pick_video(m):
    """One YouTube key: official clip, else official trailer, else any trailer."""
    youtube = [v for v in m.get("videos", {}).get("results", []) if v.get("site") == "YouTube"]
    ranked = ([v for v in youtube if v.get("type") == "Clip" and v.get("official")]
              + [v for v in youtube if v.get("type") == "Trailer" and v.get("official")]
              + [v for v in youtube if v.get("type") == "Trailer" and not v.get("official")])
    return ranked[0]["key"] if ranked else None


def pick_release_date(m):
    """First US cinema release (limited or wide), else TMDb's own date."""
    for country in m.get("release_dates", {}).get("results", []):
        if country.get("iso_3166_1") == "US":
            dates = sorted(d["release_date"][:10] for d in country.get("release_dates", [])
                           if d.get("type") in (2, 3))
            if dates:
                return dates[0]
    return blank_to_none(m.get("release_date"))


# ---- Step 1: genres and countries ------------------------------------------
def load_genres():
    """18 genres: "Science Fiction" stored as "Sci-fi", "TV Movie" left out (CLAUDE.md)."""
    rows = []
    for g in get("/genre/movie/list", language="en")["genres"]:
        if g["name"] == "TV Movie":
            continue
        name = "Sci-fi" if g["name"] == "Science Fiction" else g["name"]
        rows.append({"genre_id": g["id"], "name": name})
    return rows


def load_countries():
    return [{"code": c["iso_3166_1"], "name": c["english_name"]}
            for c in get("/configuration/countries", language="en-US")]


# ---- Step 2: the list of movies --------------------------------------------
def discover(count, **filters):
    """Movie ids from TMDb's discover search, most popular first, 20 per page."""
    ids, page = [], 1
    while len(ids) < count and page <= 500:
        result = get("/discover/movie", page=page, sort_by="popularity.desc",
                     include_adult="false", include_video="false", language="en-US", **filters)
        for m in result["results"]:
            if m["id"] not in ids:
                ids.append(m["id"])
        if page >= result["total_pages"]:
            break
        page += 1
    return ids[:count]


# ---- Step 3: details for one movie -----------------------------------------
def movie_details(movie_id):
    return get(f"/movie/{movie_id}", language="en-US",
               append_to_response="images,videos,release_dates",
               include_image_language="en,null")


# ---- Step 4: saving --------------------------------------------------------
def save_csv(table, columns, rows):
    path = DATA / f"{table}.csv.gz"
    with gzip.open(path, "wt", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(columns)
        for row in rows:
            writer.writerow(["" if row.get(c) is None else row.get(c) for c in columns])
    print(f"  {path.relative_to(ROOT)}: {len(rows)} rows")


def main():
    DATA.mkdir(exist_ok=True)
    today = date.today().isoformat()

    print("Genres and countries...")
    genres = load_genres()
    countries = load_countries()
    genre_ids = {g["genre_id"] for g in genres}
    country_codes = {c["code"] for c in countries}

    print(f"Finding {POPULAR_COUNT} popular and {UPCOMING_COUNT} upcoming movies...")
    popular = discover(POPULAR_COUNT, **{"vote_count.gte": MIN_VOTES,
                                         "primary_release_date.lte": today})
    upcoming = discover(UPCOMING_COUNT, **{"primary_release_date.gte": today})
    movie_ids = list(dict.fromkeys(popular + upcoming))   # a movie in both lists is kept once

    movies, movie_genres, movie_countries, seen_imdb = [], [], [], set()
    print(f"Getting details for {len(movie_ids)} movies...")
    for n, movie_id in enumerate(movie_ids, start=1):
        try:
            m = movie_details(movie_id)
        except requests.HTTPError as e:
            print(f"  skipped movie {movie_id}: {e}")
            continue

        imdb_id = blank_to_none(m.get("imdb_id"))
        if imdb_id in seen_imdb:          # imdb_id is UNIQUE in the schema
            imdb_id = None
        if imdb_id:
            seen_imdb.add(imdb_id)

        movies.append({
            "movie_id": m["id"],
            "title": m.get("title") or m.get("original_title"),
            "original_title": blank_to_none(m.get("original_title")),
            "original_language": blank_to_none(m.get("original_language")),
            "overview": blank_to_none(m.get("overview")),
            "release_date": pick_release_date(m),
            "runtime_min": blank_to_none(m.get("runtime")),
            "popularity": round(m.get("popularity") or 0, 4),
            "vote_average": round(m.get("vote_average") or 0, 3),
            "vote_count": m.get("vote_count") or 0,
            "poster_path": blank_to_none(m.get("poster_path")),
            "backdrop_path": pick_backdrop(m),
            "logo_path": pick_logo(m),
            "video_key": pick_video(m),
            "adult": 1 if m.get("adult") else 0,
            "imdb_id": imdb_id,
            # imdb_rating, age_rating, awards stay empty until OMDb enrichment
        })

        # One row per (movie, genre). All genres are stored; the frontend decides how many to show.
        for g in m.get("genres", []):
            if g["id"] in genre_ids:
                movie_genres.append({"movie_id": m["id"], "genre_id": g["id"]})

        # One row per origin country that exists in the country table
        for code in dict.fromkeys(m.get("origin_country") or []):
            if code in country_codes:
                movie_countries.append({"movie_id": m["id"], "code": code})

        if n % 100 == 0:
            print(f"  {n}/{len(movie_ids)}")

    print("Saving CSVs to data/...")
    save_csv("genre", ["genre_id", "name"], genres)
    save_csv("country", ["code", "name"], countries)
    save_csv("movie", ["movie_id", "title", "original_title", "original_language", "overview",
                       "release_date", "runtime_min", "popularity", "vote_average", "vote_count",
                       "poster_path", "backdrop_path", "logo_path", "video_key", "adult",
                       "imdb_id", "imdb_rating", "age_rating", "awards"], movies)
    save_csv("movie_genre", ["movie_id", "genre_id"], movie_genres)
    save_csv("movie_country", ["movie_id", "code"], movie_countries)
    save_csv("dataset_meta", ["name", "value"], [{"name": "snapshot_version", "value": today}])

    (DATA / "SNAPSHOT.md").write_text(
        f"# TMDb snapshot\n\n"
        f"Pulled {today} with scripts/import_tmdb.py.\n\n"
        f"- {len(popular)} released movies, most popular first, at least {MIN_VOTES} votes\n"
        f"- {len(upcoming)} upcoming movies (release date on or after {today})\n"
        f"- No adult movies\n\n"
        f"| Table | Rows |\n|---|---|\n"
        f"| movie | {len(movies)} |\n| genre | {len(genres)} |\n| country | {len(countries)} |\n"
        f"| movie_genre | {len(movie_genres)} |\n| movie_country | {len(movie_countries)} |\n\n"
        f"Empty cells in the CSVs mean NULL.\n\n"
        f"This product uses the TMDB API but is not endorsed or certified by TMDB.\n",
        encoding="utf-8")
    print("Done.")


if __name__ == "__main__":
    main()