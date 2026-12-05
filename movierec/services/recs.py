"""Use cases 2-4: recommendations, dismissing them, and upcoming releases.

The engine does the scoring; this module feeds it the user's data and saves each run.
STUB: user data and runs live in fake_data; the docstrings say what the SQL should do.
"""
from datetime import datetime

from movierec import engine
from movierec.services import fake_data as fake
from movierec.services import prefs

_catalog = None


def catalog(conn):
    """The engine's catalog, built once per process (from MySQL + cache/catalog.npz, or from the fake data)."""
    global _catalog
    if _catalog is None:
        _catalog = engine.load_from_db(conn) if conn else engine.build_catalog(*fake.catalog_rows())
    return _catalog


def latest(conn, user_id):
    """SQL: the user's newest 'for_you' run with its non-dismissed recommendation rows, ordered by taste_no, rank.
    No run yet: generate one."""
    runs = [r for r in fake.runs if r["user_id"] == user_id and r["kind"] == "for_you"]
    return _render(runs[-1], user_id) if runs else generate(conn, user_id)


def generate(conn, user_id):
    result = engine.recommend(catalog(conn), _user_input(conn, user_id))
    return _render(_save_run(conn, user_id, "for_you", result), user_id)


def upcoming(conn, user_id, limit):
    """Unreleased movies picked by the engine from the user's tastes, soonest first."""
    result = engine.recommend(catalog(conn), _user_input(conn, user_id), upcoming=True, slots=limit)
    run = _save_run(conn, user_id, "upcoming", result)
    cards = [m for t in _render(run, user_id)["tastes"] for m in t["movies"]]
    return sorted(cards, key=lambda m: (m["release_date"], m["movie_id"]))


def dismiss(conn, user_id, movie_id):
    """SQL: UPDATE recommendation JOIN recommendation_run USING (run_id) SET dismissed = 1
    WHERE user_id = %s AND movie_id = %s; commit."""
    fake.check_movie(movie_id)
    fake.dismissed.add((user_id, movie_id))


def _user_input(conn, user_id):
    """SQL: the user's ratings (movie_id, stars), unrated watchlist ids, dismissed movie ids across all their runs,
    and their preferences."""
    p = prefs.get(conn, user_id)
    return engine.UserInput(
        ratings={mid: r["stars"] for (uid, mid), r in fake.ratings.items() if uid == user_id},
        watchlist={mid for uid, mid in fake.watchlist if uid == user_id},
        favorite_genres=p["genre_ids"],
        dismissed={mid for uid, mid in fake.dismissed if uid == user_id},
        min_rating=p["min_rating"],
        countries=p["country_codes"],
    )


def _save_run(conn, user_id, kind, result):
    """SQL, one transaction: INSERT the recommendation_run (user_id, kind, created_at, params as JSON), then
    executemany the recommendation rows (run_id, movie_id, rank, score, taste_no); commit. Labels and `because`
    can be stored too or recomputed on read: a schema decision for the team."""
    run = {
        "run_id": len(fake.runs) + 1, "user_id": user_id, "kind": kind,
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
