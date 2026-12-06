"""Use case 2 (save): a user's saved movies (the "watchlist"). STUB: uses fake_data."""
from datetime import datetime

from movierec.services import fake_data as fake


def for_user(conn, user_id):
    """SQL: the user's saved movies joined to movie (Movie fields), most recently saved first, ties by movie_id."""
    rows = [(movie_id, saved_at) for (uid, movie_id), saved_at in fake.saved.items() if uid == user_id]
    rows.sort(key=lambda row: (-row[1].timestamp(), row[0]))
    return [fake.card(movie_id, user_id) for movie_id, _ in rows]


def add(conn, user_id, movie_id):
    """SQL: INSERT ... AS new ON DUPLICATE KEY UPDATE saved_at = saved.saved_at (a no-op, so saving twice is fine);
    commit. An unknown movie fails the foreign key (1452), which becomes a 404."""
    fake.check_movie(movie_id)
    fake.saved.setdefault((user_id, movie_id), datetime.now().replace(microsecond=0))


def remove(conn, user_id, movie_id):
    """SQL: DELETE FROM saved WHERE user_id = %s AND movie_id = %s; commit."""
    fake.saved.pop((user_id, movie_id), None)
