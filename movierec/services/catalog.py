"""Use cases 1, 3 and 4: genre/country lookups, browsing, search, trending, upcoming, similar and movie details.
STUB: uses fake_data. Every movie list takes an optional user_id that fills in `user_stars` and `is_saved`."""
from datetime import date

from movierec.services import NotFound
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


def genre_ids(conn, names):
    """Genre names (any case) -> ids. SQL: SELECT genre_id, name FROM genre WHERE name IN (%s, %s, ...)."""
    by_name = {n.lower(): i for i, n in fake.GENRES.items()}
    unknown = [n for n in names if n.lower() not in by_name]
    if unknown:
        raise NotFound(f"Unknown genre: {', '.join(unknown)}")
    return [by_name[n.lower()] for n in names]


def countries(conn):
    """SQL: SELECT code, name FROM country ORDER BY name."""
    return sorted(({"code": c, "name": n} for c, n in fake.COUNTRIES.items()), key=lambda c: c["name"])


def browse(conn, q, genre_id, country, min_rating, year_from, year_to, sort, limit, offset, user_id):
    """SQL: sp_filter_movies (NULL = no filter) or the equivalent SELECT, joined to genres, the community rating and
    the user's rating/saved rows. Fetch limit + 1 rows to know whether there is a next page."""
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


def search(conn, q, limit, user_id):
    """SQL: title LIKE %s (wildcards in the value), most popular first, ties by movie_id."""
    return browse(conn, q, None, None, None, None, None, "popularity", limit, 0, user_id)["items"]


def trending(conn, genre_id, limit, user_id):
    """SQL: released movies (release_date <= CURDATE()), optionally with the genre, by popularity DESC, movie_id."""
    rows = [m for m in fake.MOVIES.values()
            if m["release_date"] and m["release_date"] <= date.today()
            and (genre_id is None or genre_id in m["genre_ids"])]
    rows.sort(key=lambda m: (-m["popularity"], m["movie_id"]))
    return [fake.card(m["movie_id"], user_id) for m in rows[:limit]]


def upcoming(conn, genre_ids, limit, user_id):
    """SQL: release_date > CURDATE(), optionally having any of the genres (EXISTS on movie_genre), soonest first,
    ties by movie_id. Not personalized: users/{id}/upcoming is the engine-ranked version."""
    rows = [m for m in fake.MOVIES.values()
            if m["release_date"] and m["release_date"] > date.today()
            and (not genre_ids or set(genre_ids) & set(m["genre_ids"]))]
    rows.sort(key=lambda m: (m["release_date"], m["movie_id"]))
    return [fake.card(m["movie_id"], user_id) for m in rows[:limit]]


def similar(conn, movie_id, limit, user_id):
    """SQL: self-join movie_genre on genre_id to count genres shared with this movie, GROUP BY the other movie;
    released movies only; ORDER BY shared DESC, vote_average DESC, movie_id."""
    fake.check_movie(movie_id)
    mine = set(fake.MOVIES[movie_id]["genre_ids"])
    rows = [(len(mine & set(m["genre_ids"])), m) for m in fake.MOVIES.values()
            if m["movie_id"] != movie_id and m["release_date"] and m["release_date"] <= date.today()]
    rows = [(shared, m) for shared, m in rows if shared > 0]
    rows.sort(key=lambda r: (-r[0], -r[1]["vote_average"], r[1]["movie_id"]))
    return [fake.card(m["movie_id"], user_id) for _, m in rows[:limit]]


def movie(conn, movie_id, user_id):
    """SQL: one movie with its genre and country names, the community rating (AVG and COUNT over rating), and the
    user's rating and saved row if user_id is given."""
    fake.check_movie(movie_id)
    return fake.card(movie_id, user_id)
