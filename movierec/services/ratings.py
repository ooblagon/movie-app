"""Star ratings and reviews. STUB: uses fake_data."""
from datetime import datetime

from movierec.services import fake_data as fake


def for_user(conn, user_id):
    """SQL: the user's ratings joined to movie (card fields), newest first, ties broken by movie_id."""
    rows = [(movie_id, r) for (uid, movie_id), r in fake.ratings.items() if uid == user_id]
    rows.sort(key=lambda row: (-row[1]["rated_at"].timestamp(), row[0]))
    return [{**fake.card(movie_id, user_id), **r} for movie_id, r in rows]


def upsert(conn, user_id, movie_id, stars, review_text):
    """SQL: INSERT INTO rating ... VALUES (...) AS new ON DUPLICATE KEY UPDATE stars = new.stars, ...; commit.
    An unknown movie fails the foreign key (1452), which becomes a 404."""
    fake.check_movie(movie_id)
    rating = {"stars": stars, "review_text": review_text, "rated_at": datetime.now().replace(microsecond=0)}
    fake.ratings[(user_id, movie_id)] = rating
    return {"movie_id": movie_id, **rating}


def delete(conn, user_id, movie_id):
    """SQL: DELETE FROM rating WHERE user_id = %s AND movie_id = %s; commit. Deleting a missing rating is fine."""
    fake.ratings.pop((user_id, movie_id), None)
