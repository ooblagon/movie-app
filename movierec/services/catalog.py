"""Use cases 1 and 3: genre/country lookups, browsing and movie details. STUB: uses fake_data."""
from movierec.services import fake_data as fake

# With SQL this becomes a whitelist of ORDER BY clauses, each ending in movie_id so pages never shuffle,
# e.g. {"popularity": "popularity DESC, movie_id", ...}. Never put request text into ORDER BY directly.
SORT_KEYS = {
    "popularity": lambda m: -m["popularity"],
    "rating": lambda m: -m["vote_average"],
    "release_date": lambda m: -m["release_date"].toordinal() if m["release_date"] else float("inf"),
    "title": lambda m: m["title"].lower(),
}


def genres(conn):
    """SQL: SELECT genre_id, name FROM genre ORDER BY name."""
    return sorted(({"genre_id": i, "name": n} for i, n in fake.GENRES.items()), key=lambda g: g["name"])


def countries(conn):
    """SQL: SELECT code, name FROM country ORDER BY name."""
    return sorted(({"code": c, "name": n} for c, n in fake.COUNTRIES.items()), key=lambda c: c["name"])


def browse(conn, q, genre_id, country, min_rating, year_from, year_to, sort, limit, offset, user_id):
    """SQL: sp_filter_movies (NULL = no filter) or the equivalent SELECT, joined to genres and the user's
    rating/watchlist rows for the card fields. Fetch limit + 1 rows to know whether there is a next page."""
    def keep(m):
        year = m["release_date"].year if m["release_date"] else None
        return ((q is None or q.lower() in m["title"].lower())
                and (genre_id is None or genre_id in m["genre_ids"])
                and (country is None or country in m["country_codes"])
                and (min_rating is None or m["vote_average"] >= min_rating)
                and (year_from is None or (year is not None and year >= year_from))
                and (year_to is None or (year is not None and year <= year_to)))

    rows = sorted(filter(keep, fake.MOVIES.values()), key=lambda m: (SORT_KEYS[sort](m), m["movie_id"]))
    page = rows[offset:offset + limit + 1]
    return {
        "items": [fake.card(m["movie_id"], user_id) for m in page[:limit]],
        "next_offset": offset + limit if len(page) > limit else None,
    }


def movie(conn, movie_id, user_id):
    """SQL: one movie with its genre and country names, plus the user's rating and watchlist row if user_id is given."""
    fake.check_movie(movie_id)
    return fake.card(movie_id, user_id)
