"""Use cases 1, 3 and 4: genre/country lookups, browsing, search, trending, upcoming, similar and movie details.
Every movie list takes an optional user_id that fills in `user_stars` and `is_saved`."""
from movierec.services import NotFound
from movierec.services.cards import cards, placeholders
from movierec.services.providers import REGION

# ORDER BY clauses by the request's `sort`. Each ends in movie_id so pages never shuffle.
SORTS = {
    "popularity": "m.popularity DESC, m.movie_id",
    "rating": "m.vote_average DESC, m.movie_id",
    "release_date": "m.release_date IS NULL, m.release_date DESC, m.movie_id",
    "title": "m.title, m.movie_id",
}

HAS_GENRE = "EXISTS (SELECT 1 FROM movie_genre mg WHERE mg.movie_id = m.movie_id AND mg.genre_id = %s)"


def genres(conn):
    with conn.cursor() as cur:
        cur.execute("SELECT genre_id, name FROM genre ORDER BY name")
        return cur.fetchall()


def genre_ids(conn, names):
    """Genre names (any case: the column's collation ignores case) -> ids, in the same order."""
    if not names:
        return []
    with conn.cursor() as cur:
        cur.execute(f"SELECT genre_id, name FROM genre WHERE name IN ({placeholders(names)})", names)
        by_name = {r["name"].lower(): r["genre_id"] for r in cur.fetchall()}
    unknown = [n for n in names if n.lower() not in by_name]
    if unknown:
        raise NotFound(f"Unknown genre: {', '.join(unknown)}")
    return [by_name[n.lower()] for n in names]


def countries(conn):
    with conn.cursor() as cur:
        cur.execute("SELECT code, name FROM country ORDER BY name")
        return cur.fetchall()


def like(text):
    """A LIKE pattern matching `text` anywhere, with its own % and _ taken literally."""
    return "%" + text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"


def browse(conn, q, genre_id, country, min_rating, year_from, year_to, sort, limit, offset, user_id,
           provider_id=None, on_my_services=False):
    """Every filter is `(%s IS NULL OR ...)`, so a NULL turns it off (the contract sp_filter_movies will have).
    provider_id keeps movies on that streaming service; on_my_services keeps movies on any of the user's (none
    if they picked no services). Fetches limit + 1 rows to know whether there is a next page."""
    services_of = user_id if on_my_services else None
    rows = cards(conn, user_id, f"""
        WHERE (%s IS NULL OR m.title LIKE %s)
          AND (%s IS NULL OR {HAS_GENRE})
          AND (%s IS NULL OR EXISTS (SELECT 1 FROM movie_country mc WHERE mc.movie_id = m.movie_id AND mc.code = %s))
          AND (%s IS NULL OR m.vote_average >= %s)
          AND (%s IS NULL OR YEAR(m.release_date) >= %s)
          AND (%s IS NULL OR YEAR(m.release_date) <= %s)
          AND (%s IS NULL OR EXISTS (SELECT 1 FROM movie_provider mp
                                      WHERE mp.movie_id = m.movie_id AND mp.provider_id = %s AND mp.region = %s))
          AND (%s IS NULL OR EXISTS (SELECT 1 FROM movie_provider mp
                                       JOIN user_provider_pref up ON up.provider_id = mp.provider_id
                                      WHERE mp.movie_id = m.movie_id AND mp.region = %s AND up.user_id = %s))
        ORDER BY {SORTS[sort]}
        LIMIT %s OFFSET %s""",
        (q, like(q) if q else None, genre_id, genre_id, country, country, min_rating, min_rating,
         year_from, year_from, year_to, year_to, provider_id, provider_id, REGION, services_of, REGION, services_of,
         limit + 1, offset))
    return {"items": rows[:limit], "next_offset": offset + limit if len(rows) > limit else None}


def search(conn, q, limit, user_id):
    """Title matches, most popular first."""
    return cards(conn, user_id, f"WHERE m.title LIKE %s ORDER BY {SORTS['popularity']} LIMIT %s", (like(q), limit))


def trending(conn, genre_id, limit, user_id):
    """Released movies, optionally of one genre, most popular first."""
    return cards(conn, user_id, f"""
        WHERE m.release_date <= CURDATE() AND (%s IS NULL OR {HAS_GENRE})
        ORDER BY {SORTS['popularity']} LIMIT %s""", (genre_id, genre_id, limit))


def upcoming(conn, genre_ids, limit, user_id):
    """Unreleased movies with any of the genres (all movies if none are given), soonest first.
    Not personalized: users/{id}/upcoming is the engine-ranked version."""
    genre_filter = ""
    if genre_ids:
        genre_filter = (" AND EXISTS (SELECT 1 FROM movie_genre mg WHERE mg.movie_id = m.movie_id"
                        f" AND mg.genre_id IN ({placeholders(genre_ids)}))")
    return cards(conn, user_id, f"""
        WHERE m.release_date > CURDATE(){genre_filter}
        ORDER BY m.release_date, m.movie_id LIMIT %s""", (*genre_ids, limit))


def similar(conn, movie_id, limit, user_id):
    """Released movies sharing the most genres with this one: a self-join of movie_genre on genre_id, counted per
    other movie. Ties go to the better-rated movie."""
    require_movie(conn, movie_id)
    return cards(conn, user_id, """
        JOIN (SELECT other.movie_id, COUNT(*) AS shared
                FROM movie_genre this
                JOIN movie_genre other ON other.genre_id = this.genre_id AND other.movie_id <> this.movie_id
               WHERE this.movie_id = %s
               GROUP BY other.movie_id) AS sim ON sim.movie_id = m.movie_id
        WHERE m.release_date <= CURDATE()
        ORDER BY sim.shared DESC, m.vote_average DESC, m.movie_id LIMIT %s""", (movie_id, limit))


def movie(conn, movie_id, user_id):
    rows = cards(conn, user_id, "WHERE m.movie_id = %s", (movie_id,))
    if not rows:
        raise NotFound("Unknown movie")
    return rows[0]


def require_movie(conn, movie_id):
    with conn.cursor() as cur:
        cur.execute("SELECT 1 FROM movie WHERE movie_id = %s", (movie_id,))
        if cur.fetchone() is None:
            raise NotFound("Unknown movie")
