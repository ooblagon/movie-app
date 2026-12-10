"""Use cases 2-4: recommendations, dismissing them, and personalized upcoming releases.

The engine does the scoring; this module feeds it the user's data from MySQL and saves each run:
one recommendation_run row (params = the engine settings, the filters and each taste's label and `because` ids,
as JSON) and one recommendation row per picked movie.
"""
import json

from movierec import engine
from movierec.services import catalog as catalog_service
from movierec.services import prefs, providers
from movierec.services.cards import cards, placeholders

_catalog = None


def catalog(conn):
    """The engine's catalog, loaded once per process (from cache/catalog.npz when the snapshot is unchanged)."""
    global _catalog
    if _catalog is None:
        _catalog = engine.load_from_db(conn)
    return _catalog


def latest(conn, user_id):
    """The user's newest run, unless their taste changed after it was made (users.taste_changed_at, kept by
    triggers); then, or with no run yet, make a fresh one. So a new rating shows up on the next GET, and page
    views alone add no rows."""
    with conn.cursor() as cur:
        cur.execute("""SELECT r.run_id, r.created_at, r.params
                       FROM recommendation_run r JOIN users u ON u.user_id = r.user_id
                       WHERE r.user_id = %s AND (u.taste_changed_at IS NULL OR u.taste_changed_at < r.created_at)
                       ORDER BY r.created_at DESC, r.run_id DESC LIMIT 1""", (user_id,))
        run = cur.fetchone()
    return _render(conn, run, user_id) if run else generate(conn, user_id)


def generate(conn, user_id, genre=None, country=None, min_rating=None, year=None, any_service=False):
    """A fresh, saved run. The optional filters narrow the candidates; country and min_rating replace the user's
    saved preference for this run. A user who picked streaming services only gets movies on them, unless
    any_service is set."""
    user = _user_input(conn, user_id)
    if not any_service:
        user.on_services = providers.on_my_services(conn, user_id)
    if genre is not None:
        user.genre_id = catalog_service.genre_ids(conn, [genre])[0]
    if country is not None:
        user.countries = [country]
    if min_rating is not None:
        user.min_rating = min_rating
    user.year = year
    result = engine.recommend(catalog(conn), user)
    filters = {"genre": genre, "country": country, "min_rating": min_rating, "year": year,
               "any_service": any_service}
    run = _save_run(conn, user_id, result, filters, on_my_services=user.on_services is not None)
    return _render(conn, run, user_id)


def upcoming(conn, user_id, limit):
    """Unreleased movies picked by the engine from the user's tastes, soonest first. Computed on every call and
    never saved (it takes milliseconds), so page views don't add rows. Not limited to the user's streaming
    services: unreleased movies aren't streaming anywhere yet."""
    result = engine.recommend(catalog(conn), _user_input(conn, user_id), upcoming=True, slots=limit)
    ids = [movie_id for t in result["tastes"] for movie_id, _ in t["picks"]]
    if not ids:
        return []
    return cards(conn, user_id, f"WHERE m.movie_id IN ({placeholders(ids)}) ORDER BY m.release_date, m.movie_id",
                 ids)


def dismiss(conn, user_id, movie_id, dismissed=True):
    """Marks the movie dismissed (or, with dismissed=False, not dismissed: the Undo of a "Not tonight") in every
    run of the user's. The latest run is kept either way: it hides dismissed rows when shown, so an Undo brings
    the movie back in place, and later runs leave dismissed movies out."""
    catalog_service.require_movie(conn, movie_id)
    with conn.cursor() as cur:
        cur.execute("""UPDATE recommendation r JOIN recommendation_run rr ON rr.run_id = r.run_id
                       SET r.dismissed = %s WHERE rr.user_id = %s AND r.movie_id = %s""",
                    (int(dismissed), user_id, movie_id))
    conn.commit()


def _user_input(conn, user_id):
    """Everything the engine needs about the user, in one query: ratings, saved, liked (onboarding), watched and
    dismissed movies (dismissals across all their runs), tagged by kind. The other preferences come from
    prefs.get."""
    with conn.cursor() as cur:
        cur.execute("""
            SELECT 'rating' AS kind, movie_id, rating FROM rating WHERE user_id = %s
            UNION ALL
            SELECT 'saved', movie_id, NULL FROM saved WHERE user_id = %s
            UNION ALL
            SELECT 'liked', movie_id, NULL FROM user_movie_pref WHERE user_id = %s
            UNION ALL
            SELECT 'watched', movie_id, NULL FROM watched WHERE user_id = %s
            UNION ALL
            SELECT DISTINCT 'dismissed', r.movie_id, NULL
              FROM recommendation r JOIN recommendation_run rr ON rr.run_id = r.run_id
             WHERE rr.user_id = %s AND r.dismissed = 1""", (user_id,) * 5)
        rows = cur.fetchall()
    p = prefs.get(conn, user_id)
    return engine.UserInput(
        ratings={r["movie_id"]: r["rating"] for r in rows if r["kind"] == "rating"},
        saved={r["movie_id"] for r in rows if r["kind"] == "saved"},
        liked={r["movie_id"] for r in rows if r["kind"] == "liked"},
        watched={r["movie_id"] for r in rows if r["kind"] == "watched"},
        dismissed={r["movie_id"] for r in rows if r["kind"] == "dismissed"},
        favorite_genres=p["genre_ids"],
        min_rating=p["min_rating"],
        countries=p["country_codes"],
    )


def _save_run(conn, user_id, result, filters, on_my_services):
    """One transaction: the run row, then its recommendation rows ranked 1..n in pick order."""
    tastes = [{"taste_no": t["taste_no"], "label": t["label"], "because": t["because"]} for t in result["tastes"]]
    params = {"engine": result["params"], "filters": filters, "on_my_services": on_my_services, "tastes": tastes}
    rows = [(movie_id, score, t["taste_no"]) for t in result["tastes"] for movie_id, score in t["picks"]]
    with conn.cursor() as cur:
        cur.execute("INSERT INTO recommendation_run (user_id, params) VALUES (%s, %s)",
                    (user_id, json.dumps(params)))
        run_id = cur.lastrowid
        cur.executemany("INSERT INTO recommendation (run_id, movie_id, `rank`, score, taste_no)"
                        " VALUES (%s, %s, %s, %s, %s)",
                        [(run_id, movie_id, rank, score, taste_no)
                         for rank, (movie_id, score, taste_no) in enumerate(rows, start=1)])
        cur.execute("SELECT run_id, created_at, params FROM recommendation_run WHERE run_id = %s", (run_id,))
        run = cur.fetchone()
    conn.commit()
    return run


def _render(conn, run, user_id):
    """A saved run in the Recommendations shape: its non-dismissed movies grouped by taste, in rank order, and the
    titles of each taste's `because` movies."""
    params = json.loads(run["params"])
    tastes = params["tastes"]
    movies = cards(conn, user_id, """
        JOIN recommendation rec ON rec.movie_id = m.movie_id
        WHERE rec.run_id = %s AND rec.dismissed = 0
        ORDER BY rec.taste_no, rec.`rank`""", (run["run_id"],), columns=", rec.score, rec.taste_no")
    because_ids = sorted({movie_id for t in tastes for movie_id in t["because"]})
    titles = {}
    if because_ids:
        with conn.cursor() as cur:
            cur.execute(f"SELECT movie_id, title FROM movie WHERE movie_id IN ({placeholders(because_ids)})",
                        because_ids)
            titles = {r["movie_id"]: r["title"] for r in cur.fetchall()}
    return {
        "run_id": run["run_id"],
        "created_at": run["created_at"],
        "on_my_services": params.get("on_my_services", False),  # runs from before streaming services: False
        "tastes": [{"taste_no": t["taste_no"], "label": t["label"],
                    "because": [titles[i] for i in t["because"] if i in titles],
                    "movies": [m for m in movies if m["taste_no"] == t["taste_no"]]}
                   for t in tastes],
    }
