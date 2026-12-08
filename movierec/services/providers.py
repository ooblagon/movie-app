"""Streaming services (TMDb watch providers, subscription only): the onboarding list, and which movies are on the
services a user has. The snapshot holds one region for now; REGION is the one every query uses."""

REGION = "US"


def all_providers(conn):
    """Services that carry at least one movie in the region, most movies first, for the onboarding picker."""
    with conn.cursor() as cur:
        cur.execute("""
            SELECT p.provider_id, p.name, p.logo_path, COUNT(*) AS movie_count
            FROM provider p JOIN movie_provider mp ON mp.provider_id = p.provider_id
            WHERE mp.region = %s
            GROUP BY p.provider_id, p.name, p.logo_path
            ORDER BY movie_count DESC, p.name, p.provider_id""", (REGION,))
        return cur.fetchall()


def on_my_services(conn, user_id):
    """The movie ids on any of the user's services in the region, or None when the user picked no services
    (then nothing is filtered)."""
    with conn.cursor() as cur:
        cur.execute("""
            SELECT u.user_id, mp.movie_id
            FROM user_provider_pref u
            LEFT JOIN movie_provider mp ON mp.provider_id = u.provider_id AND mp.region = %s
            WHERE u.user_id = %s""", (REGION, user_id))
        rows = cur.fetchall()
    if not rows:
        return None
    return {r["movie_id"] for r in rows if r["movie_id"] is not None}
