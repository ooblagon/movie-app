"""The one query behind every movie list: movie rows in the API's Movie shape.

CARD_SELECT joins each movie to its genre, country and streaming service names, our users' average rating and the
given user's own rating, saved and watched rows (aliases `mine`, `s` and `w`). Callers append the rest: more JOINs,
WHERE, ORDER BY, LIMIT.
"""
from movierec.services.providers import REGION

CARD_SELECT = """
SELECT m.movie_id, m.movie_id AS tmdb_id, m.title, m.release_date,
       m.release_date IS NULL OR m.release_date <= CURDATE() AS is_released, m.runtime_min, m.overview,
       m.poster_path, m.backdrop_path, m.logo_path, m.video_key, m.vote_average, m.vote_count,
       m.imdb_rating, m.age_rating, m.awards,
       (SELECT GROUP_CONCAT(g.name ORDER BY g.name SEPARATOR '|')
          FROM movie_genre mg JOIN genre g ON g.genre_id = mg.genre_id
         WHERE mg.movie_id = m.movie_id) AS genres,
       (SELECT GROUP_CONCAT(c.name ORDER BY c.name SEPARATOR '|')
          FROM movie_country mc JOIN country c ON c.code = mc.code
         WHERE mc.movie_id = m.movie_id) AS countries,
       (SELECT GROUP_CONCAT(p.name ORDER BY p.name SEPARATOR '|')
          FROM movie_provider mp JOIN provider p ON p.provider_id = mp.provider_id
         WHERE mp.movie_id = m.movie_id AND mp.region = %s) AS providers,
       stats.avg_rating, COALESCE(stats.rating_count, 0) AS rating_count,
       mine.rating AS user_stars, mine.review, mine.updated_at,
       s.user_id IS NOT NULL AS is_saved, w.user_id IS NOT NULL AS is_watched{columns}
FROM movie m
LEFT JOIN (SELECT movie_id, ROUND(AVG(rating), 2) AS avg_rating, COUNT(*) AS rating_count
             FROM rating GROUP BY movie_id) AS stats ON stats.movie_id = m.movie_id
LEFT JOIN rating mine ON mine.movie_id = m.movie_id AND mine.user_id = %s
LEFT JOIN saved s ON s.movie_id = m.movie_id AND s.user_id = %s
LEFT JOIN watched w ON w.movie_id = m.movie_id AND w.user_id = %s
"""


def cards(conn, user_id, rest, args=(), columns=""):
    """Run CARD_SELECT + rest. `rest` and `columns` are SQL written in code, never request text; every value
    goes in `args`. Without a user_id, user_stars is null and is_saved and is_watched are false."""
    with conn.cursor() as cur:
        cur.execute(CARD_SELECT.format(columns=columns) + rest, (REGION, user_id, user_id, user_id, *args))
        rows = cur.fetchall()
    for row in rows:
        row["genres"] = row["genres"].split("|") if row["genres"] else []
        row["countries"] = row["countries"].split("|") if row["countries"] else []
        row["providers"] = row["providers"].split("|") if row["providers"] else []
        row["is_saved"] = bool(row["is_saved"])
        row["is_watched"] = bool(row["is_watched"])
        row["is_released"] = bool(row["is_released"])
    return rows


def placeholders(values):
    """'%s, %s, %s' for an IN (...) list. Only the placeholders go into the SQL; the values go in args."""
    return ", ".join(["%s"] * len(values))
