"""Star ratings (1-5) and reviews. STUB: uses fake_data."""
from datetime import date, datetime

from movierec.services import Invalid
from movierec.services import fake_data as fake


def for_user(conn, user_id):
    """SQL: the user's ratings joined to movie (Movie fields), most recently updated first, ties by movie_id."""
    rows = [(movie_id, r) for (uid, movie_id), r in fake.ratings.items() if uid == user_id]
    rows.sort(key=lambda row: (-row[1]["updated_at"].timestamp(), row[0]))
    return [{**fake.card(movie_id, user_id), **r} for movie_id, r in rows]


def upsert(conn, user_id, movie_id, rating, review):
    """SQL: INSERT INTO rating ... VALUES (...) AS new ON DUPLICATE KEY UPDATE rating = new.rating, ...; commit.
    An unknown movie fails the foreign key (1452 -> 404). The rating_released_* triggers in
    db/02_views_procs.sql reject unreleased movies (1644 -> 400), so the SQL version needs no date check."""
    fake.check_movie(movie_id)
    released = fake.MOVIES[movie_id]["release_date"]
    if released and released > date.today():
        raise Invalid("Can't rate a movie that isn't out yet")
    row = {"rating": rating, "review": review, "updated_at": datetime.now().replace(microsecond=0)}
    fake.ratings[(user_id, movie_id)] = row
    return {"movie_id": movie_id, **row}


def delete(conn, user_id, movie_id):
    """SQL: DELETE FROM rating WHERE user_id = %s AND movie_id = %s; commit. Deleting a missing rating is fine."""
    fake.ratings.pop((user_id, movie_id), None)
