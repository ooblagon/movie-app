"""Star ratings (1-5) and reviews."""
from movierec.services.cards import cards


def for_user(conn, user_id):
    """The user's rated movies with their rating and review, most recently updated first."""
    rows = cards(conn, user_id, "WHERE mine.user_id IS NOT NULL ORDER BY mine.updated_at DESC, m.movie_id")
    for row in rows:
        row["rating"] = row["user_stars"]
    return rows


def upsert(conn, user_id, movie_id, rating, review):
    """Insert or update the rating. updated_at is set explicitly, because ON UPDATE now() skips a re-save that
    changes nothing. An unknown movie fails the foreign key (404); the rating_released_* triggers in
    db/02_views_procs.sql reject unreleased movies (1644 -> 400)."""
    with conn.cursor() as cur:
        cur.execute("""
            INSERT INTO rating (user_id, movie_id, rating, review) VALUES (%s, %s, %s, %s) AS new
            ON DUPLICATE KEY UPDATE rating = new.rating, review = new.review, updated_at = now()""",
                    (user_id, movie_id, rating, review))
        cur.execute("SELECT movie_id, rating, review, updated_at FROM rating WHERE user_id = %s AND movie_id = %s",
                    (user_id, movie_id))
        row = cur.fetchone()
    conn.commit()
    return row


def delete(conn, user_id, movie_id):
    """Deleting a rating that isn't there is fine."""
    with conn.cursor() as cur:
        cur.execute("DELETE FROM rating WHERE user_id = %s AND movie_id = %s", (user_id, movie_id))
    conn.commit()
