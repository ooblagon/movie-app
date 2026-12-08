"""Movies the user has seen, rated or not (the frontend's "Watched" tab).
The triggers in db/02_views_procs.sql keep this in step with ratings and the watchlist: rating or loving a movie
marks it watched, a watched movie leaves the watchlist, and un-watching deletes the rating."""
from movierec.services.cards import cards


def for_user(conn, user_id):
    """Most recently watched first, with the user's stars where they rated it."""
    return cards(conn, user_id, "WHERE w.user_id IS NOT NULL ORDER BY w.watched_at DESC, m.movie_id")


def add(conn, user_id, movie_id):
    """Idempotent. An unreleased movie fails its trigger (400), an unknown one the foreign key (404)."""
    with conn.cursor() as cur:
        cur.callproc("sp_mark_watched", (user_id, movie_id))
    conn.commit()


def remove(conn, user_id, movie_id):
    """The rating and review go too (trigger unwatched_drops_rating)."""
    with conn.cursor() as cur:
        cur.execute("DELETE FROM watched WHERE user_id = %s AND movie_id = %s", (user_id, movie_id))
    conn.commit()
