"""The movie catalog as NumPy arrays, built once and cached in cache/catalog.npz."""
from dataclasses import dataclass, fields

import numpy as np

from movierec.config import ROOT

CACHE_FILE = ROOT / "cache" / "catalog.npz"


@dataclass
class Catalog:
    movie_ids: np.ndarray      # int64, sorted; row i of every array belongs to movie_ids[i]
    X: np.ndarray              # float32 (movies x genres): IDF-weighted multi-hot, length 1; zero row = no genres
    genre_ids: np.ndarray      # int64, the genre of each column of X
    genre_names: np.ndarray    # str
    vote_average: np.ndarray   # float32
    vote_count: np.ndarray     # int64
    release_day: np.ndarray    # int64 date.toordinal(), -1 if unknown
    adult: np.ndarray          # bool
    country_row: np.ndarray    # int64, one entry per (movie, country) pair: the movie's row...
    country_code: np.ndarray   # str, ...and the country code

    def rows(self, movie_ids):
        """Row numbers of the given movie ids; ids not in the catalog are skipped."""
        ids = np.fromiter(movie_ids, dtype=np.int64)
        if ids.size == 0 or self.movie_ids.size == 0:
            return np.empty(0, dtype=np.int64)
        pos = np.minimum(np.searchsorted(self.movie_ids, ids), self.movie_ids.size - 1)
        return pos[self.movie_ids[pos] == ids]


def build_catalog(movies, movie_genres, movie_countries, genres):
    """Build from row dicts, as a DictCursor returns them:
    movies: movie_id, vote_average, vote_count, release_date (date or None), adult
    movie_genres: movie_id, genre_id    movie_countries: movie_id, code    genres: genre_id, name"""
    movies = sorted(movies, key=lambda m: m["movie_id"])
    genres = sorted(genres, key=lambda g: g["genre_id"])
    movie_ids = np.array([m["movie_id"] for m in movies], dtype=np.int64)
    genre_ids = np.array([g["genre_id"] for g in genres], dtype=np.int64)

    X = np.zeros((len(movies), len(genres)), dtype=np.float32)
    pairs = np.array([(r["movie_id"], r["genre_id"]) for r in movie_genres], dtype=np.int64).reshape(-1, 2)
    X[np.searchsorted(movie_ids, pairs[:, 0]), np.searchsorted(genre_ids, pairs[:, 1])] = 1

    n_with_genres = X.any(axis=1).sum()
    idf = np.log((1 + n_with_genres) / (1 + X.sum(axis=0))) + 1
    X *= idf
    norms = np.linalg.norm(X, axis=1, keepdims=True)
    norms[norms == 0] = 1.0  # movies with no genres stay all-zero
    X /= norms

    countries = [(r["movie_id"], r["code"]) for r in movie_countries]
    return Catalog(
        movie_ids=movie_ids,
        X=X,
        genre_ids=genre_ids,
        genre_names=np.array([g["name"] for g in genres], dtype=str),
        vote_average=np.array([float(m["vote_average"] or 0) for m in movies], dtype=np.float32),
        vote_count=np.array([m["vote_count"] or 0 for m in movies], dtype=np.int64),
        release_day=np.array([m["release_date"].toordinal() if m["release_date"] else -1 for m in movies],
                             dtype=np.int64),
        adult=np.array([bool(m["adult"]) for m in movies], dtype=bool),
        country_row=np.searchsorted(movie_ids, np.array([c[0] for c in countries], dtype=np.int64)),
        country_code=np.array([c[1] for c in countries], dtype=str),
    )


def save(catalog, version, path=CACHE_FILE):
    path.parent.mkdir(exist_ok=True)
    np.savez(path, version=np.array(version), **{f.name: getattr(catalog, f.name) for f in fields(Catalog)})


def load_cached(version, path=CACHE_FILE):
    """The cached catalog if it was built from this snapshot version, else None."""
    if not path.exists():
        return None
    with np.load(path) as data:
        if data["version"].item() != version:
            return None
        return Catalog(**{f.name: data[f.name] for f in fields(Catalog)})


def load_from_db(conn):
    """Load the catalog, from the cache when the snapshot version in dataset_meta hasn't changed.
    Table and column names are the placeholders from CLAUDE.md: adjust them once db/ exists."""
    with conn.cursor() as cur:
        cur.execute("SELECT value FROM dataset_meta WHERE name = 'snapshot_version'")
        row = cur.fetchone()
        version = row["value"] if row else "unknown"
        cached = load_cached(version)
        if cached is not None:
            return cached
        cur.execute("SELECT movie_id, vote_average, vote_count, release_date, adult FROM movie")
        movies = cur.fetchall()
        cur.execute("SELECT movie_id, genre_id FROM movie_genre")
        movie_genres = cur.fetchall()
        cur.execute("SELECT movie_id, code FROM movie_country")
        movie_countries = cur.fetchall()
        cur.execute("SELECT genre_id, name FROM genre")
        genres = cur.fetchall()
    catalog = build_catalog(movies, movie_genres, movie_countries, genres)
    save(catalog, version)
    return catalog
