"""Use case 2 (save): a user's watchlist. STUB: uses fake_data."""
from datetime import datetime

from movierec.services import fake_data as fake


def for_user(conn, user_id):
    """SQL: the user's watchlist joined to movie (card fields), most recently added first, ties by movie_id."""
    rows = [(movie_id, added) for (uid, movie_id), added in fake.watchlist.items() if uid == user_id]
    rows.sort(key=lambda row: (-row[1].timestamp(), row[0]))
    return [fake.card(movie_id, user_id) for movie_id, _ in rows]


def add(conn, user_id, movie_id):
    """SQL: INSERT ... AS new ON DUPLICATE KEY UPDATE added_at = watchlist.added_at (a no-op, so PUT is idempotent);
    commit. An unknown movie fails the foreign key (1452), which becomes a 404."""
    fake.check_movie(movie_id)
    fake.watchlist.setdefault((user_id, movie_id), datetime.now().replace(microsecond=0))


def remove(conn, user_id, movie_id):
    """SQL: DELETE FROM watchlist WHERE user_id = %s AND movie_id = %s; commit."""
    fake.watchlist.pop((user_id, movie_id), None)
