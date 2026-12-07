"""Use cases 2-4: recommendations, dismissing them, and personalized upcoming releases.

The engine does the scoring; this module feeds it the user's data and saves each run.
STUB: user data and runs live in fake_data; the docstrings say what the SQL should do.
"""
from datetime import datetime

from movierec import engine
from movierec.services import catalog as catalog_service
from movierec.services import fake_data as fake
from movierec.services import prefs

_catalog = None


def catalog(conn):
    """The engine's catalog, built once per process.
    STUB: built from the fake data even when MySQL is configured, because the other services still read
    fake_data. When they switch to SQL, use engine.load_from_db(conn) (MySQL + cache/catalog.npz)."""
    global _catalog
    if _catalog is None:
        _catalog = engine.build_catalog(*fake.catalog_rows())
    return _catalog


def latest(conn, user_id):
    """SQL: the user's newest run with its non-dismissed recommendation rows, ordered by taste_no, rank.
    No run yet: generate one."""
    runs = [r for r in fake.runs if r["user_id"] == user_id]
    return _render(runs[-1], user_id) if runs else generate(conn, user_id)


def generate(conn, user_id, genre=None, country=None, min_rating=None, year=None):
    """A fresh, saved run. The optional filters narrow the candidates; country and min_rating replace the user's
    saved preference for this run."""
    user = _user_input(conn, user_id)
    if genre is not None:
        user.genre_id = catalog_service.genre_ids(conn, [genre])[0]
    if country is not None:
        user.countries = [country]
    if min_rating is not None:
        user.min_rating = min_rating
    user.year = year
    result = engine.recommend(catalog(conn), user)
    return _render(_save_run(conn, user_id, result), user_id)


def upcoming(conn, user_id, limit):
    """Unreleased movies picked by the engine from the user's tastes, soonest first. Computed on every call and
    never saved (it takes milliseconds), so page views don't add rows."""
    result = engine.recommend(catalog(conn), _user_input(conn, user_id), upcoming=True, slots=limit)
    cards = [fake.card(mid, user_id) for t in result["tastes"] for mid, _ in t["picks"]]
    return sorted(cards, key=lambda m: (m["release_date"], m["movie_id"]))


def dismiss(conn, user_id, movie_id):
    """SQL: UPDATE recommendation JOIN recommendation_run USING (run_id) SET dismissed = 1
    WHERE user_id = %s AND movie_id = %s; commit."""
    fake.check_movie(movie_id)
    fake.dismissed.add((user_id, movie_id))


def _user_input(conn, user_id):
    """SQL: the user's ratings (movie_id, rating), saved movie ids, dismissed movie ids across all their runs, and
    their preferences."""
    p = prefs.get(conn, user_id)
    return engine.UserInput(
        ratings={mid: r["rating"] for (uid, mid), r in fake.ratings.items() if uid == user_id},
        saved={mid for uid, mid in fake.saved if uid == user_id},
        favorite_genres=p["genre_ids"],
        dismissed={mid for uid, mid in fake.dismissed if uid == user_id},
        min_rating=p["min_rating"],
        countries=p["country_codes"],
    )


def _save_run(conn, user_id, result):
    """SQL, one transaction: INSERT the recommendation_run (user_id, created_at, params as JSON), then executemany
    the recommendation rows (run_id, movie_id, rank, score, taste_no); commit. Labels and `because` can be stored
    too or recomputed on read: a schema decision for the team."""
    run = {
        "run_id": len(fake.runs) + 1, "user_id": user_id,
        "created_at": datetime.now().replace(microsecond=0), "params": result["params"],
        "tastes": [{"taste_no": t["taste_no"], "label": t["label"],
                    "because": [fake.MOVIES[mid]["title"] for mid in t["because"]],
                    "movies": t["picks"]} for t in result["tastes"]],
    }
    fake.runs.append(run)
    return run


def _render(run, user_id):
    """Turn a saved run into the Recommendations shape, leaving out dismissed movies."""
    tastes = [{**t, "movies": [{**fake.card(mid, user_id), "score": score}
                               for mid, score in t["movies"] if (user_id, mid) not in fake.dismissed]}
              for t in run["tastes"]]
    return {"run_id": run["run_id"], "created_at": run["created_at"], "tastes": tastes}
