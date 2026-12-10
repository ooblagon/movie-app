"""Use case 1: a user's favorite genres, countries and movies (the onboarding picks), streaming services and
minimum rating."""


def get(conn, user_id):
    with conn.cursor() as cur:
        cur.execute("""
            SELECT u.min_rating,
                   (SELECT GROUP_CONCAT(p.genre_id ORDER BY p.genre_id)
                      FROM user_genre_pref p WHERE p.user_id = u.user_id) AS genre_ids,
                   (SELECT GROUP_CONCAT(p.code ORDER BY p.code)
                      FROM user_country_pref p WHERE p.user_id = u.user_id) AS country_codes,
                   (SELECT GROUP_CONCAT(p.movie_id ORDER BY p.movie_id)
                      FROM user_movie_pref p WHERE p.user_id = u.user_id) AS movie_ids,
                   (SELECT GROUP_CONCAT(p.provider_id ORDER BY p.provider_id)
                      FROM user_provider_pref p WHERE p.user_id = u.user_id) AS provider_ids
            FROM users u WHERE u.user_id = %s""", (user_id,))
        row = cur.fetchone()
    return {
        "genre_ids": [int(g) for g in row["genre_ids"].split(",")] if row["genre_ids"] else [],
        "country_codes": row["country_codes"].split(",") if row["country_codes"] else [],
        "movie_ids": [int(m) for m in row["movie_ids"].split(",")] if row["movie_ids"] else [],
        "provider_ids": [int(p) for p in row["provider_ids"].split(",")] if row["provider_ids"] else [],
        "min_rating": float(row["min_rating"]) if row["min_rating"] is not None else None,
    }


def replace(conn, user_id, genre_ids, country_codes, movie_ids, provider_ids, min_rating):
    """One transaction: delete the old preference rows, insert the new ones, set min_rating, commit once.
    Onboarding is one call of this. An unknown genre, country, movie or service fails its foreign key (404), and an
    unreleased movie fails the movie_pref_released_insert trigger (400); either rolls everything back."""
    with conn.cursor() as cur:
        cur.execute("DELETE FROM user_genre_pref WHERE user_id = %s", (user_id,))
        cur.execute("DELETE FROM user_country_pref WHERE user_id = %s", (user_id,))
        cur.execute("DELETE FROM user_movie_pref WHERE user_id = %s", (user_id,))
        cur.execute("DELETE FROM user_provider_pref WHERE user_id = %s", (user_id,))
        cur.executemany("INSERT INTO user_genre_pref (user_id, genre_id) VALUES (%s, %s)",
                        [(user_id, g) for g in sorted(set(genre_ids))])
        cur.executemany("INSERT INTO user_country_pref (user_id, code) VALUES (%s, %s)",
                        [(user_id, c) for c in sorted(set(country_codes))])
        cur.executemany("INSERT INTO user_movie_pref (user_id, movie_id) VALUES (%s, %s)",
                        [(user_id, m) for m in sorted(set(movie_ids))])
        cur.executemany("INSERT INTO user_provider_pref (user_id, provider_id) VALUES (%s, %s)",
                        [(user_id, p) for p in sorted(set(provider_ids))])
        cur.execute("UPDATE users SET min_rating = %s WHERE user_id = %s", (min_rating, user_id))
    conn.commit()
    return get(conn, user_id)
