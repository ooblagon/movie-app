"""Use case 2 (save): a user's saved movies (the "watchlist")."""
from movierec.services.cards import cards


def for_user(conn, user_id):
    """Most recently saved first."""
    return cards(conn, user_id, "WHERE s.user_id IS NOT NULL ORDER BY s.saved_at DESC, m.movie_id")


def add(conn, user_id, movie_id):
    """Saving twice keeps the first saved_at (the update is a no-op). An unknown movie fails the foreign key (404)."""
    with conn.cursor() as cur:
        cur.execute("INSERT INTO saved (user_id, movie_id) VALUES (%s, %s) ON DUPLICATE KEY UPDATE saved_at = saved_at",
                    (user_id, movie_id))
    conn.commit()


def remove(conn, user_id, movie_id):
    with conn.cursor() as cur:
        cur.execute("DELETE FROM saved WHERE user_id = %s AND movie_id = %s", (user_id, movie_id))
    conn.commit()
