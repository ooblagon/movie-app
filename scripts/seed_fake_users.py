"""seed_fake_users.py: fill the database with fake users, ratings, reviews, saved movies and preferences, so the
engine has data and demos look real.

    python scripts/seed_fake_users.py --reset                       # the database in config.ini
    python scripts/seed_fake_users.py --reset --database movie_rec_test

Logs in as movie_app from config.ini. setup_db.py runs the same seed() with its own connection.
Deterministic: a fixed random seed gives the same users and reviews every run (timestamps count back from today).
Every fake username starts with fake_, so --reset can delete exactly those users; their ratings, saved movies,
preferences, runs and logins go with them through ON DELETE CASCADE. They all share DEMO_PASSWORD.
"""
import argparse
import random
import sys
from datetime import datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))  # so `python scripts/seed_fake_users.py` can import movierec

from movierec import auth  # noqa: E402

DEMO_PASSWORD = "demo-password"  # every fake user's password; the README lists it for graders

SEED = 3200
MIN_VOTES = 200  # rate recognizable movies only
NAMES = ["alex", "blair", "casey", "dana", "eli", "frankie", "gray", "harper", "indy", "jules", "kai", "lane",
         "morgan", "noor", "oakley", "parker", "quinn", "reese", "sage", "tatum", "uma", "val", "wren", "xan",
         "yael", "zion", "ari", "bo", "cruz", "drew", "emery", "finley", "gale", "hollis", "ira", "jody", "kit",
         "lou", "max", "nico", "ollie", "pat", "remy", "shay", "toby", "vic", "winter"]
# Genre combinations the generated users like. A movie fits a taste if it has every genre in it.
TASTES = [("Horror", "Thriller"), ("Romance", "Drama"), ("Sci-fi", "Adventure"), ("Animation", "Family"),
          ("Comedy", "Romance"), ("Crime", "Thriller"), ("Action", "Adventure"), ("Fantasy", "Adventure"),
          ("Mystery", "Thriller"), ("War", "Drama"), ("Comedy", "Family"), ("History", "Drama"), ("Comedy",),
          ("Documentary",), ("Music",), ("Western",), ("Horror",), ("Sci-fi", "Action")]
COUNTRIES = ["US", "GB", "FR", "JP", "KR", "IN", "ES", "DE"]
REVIEWS = {
    5: ["Loved it.", "An all-time favorite.", "Would watch again tonight.", "Instant classic."],
    4: ["Really good.", "Great watch, a few slow parts.", "Worth it.", "Very enjoyable."],
    3: ["It was fine.", "Some good moments.", "Not bad, not great."],
    2: ["Not for me.", "Dragged on.", "Disappointing."],
    1: ["Couldn't finish it.", "Really didn't like this.", "A miss."],
}


def movies_with_all(cur, genre_names):
    """Released, well-known movies that have every one of these genres (relational division: a movie qualifies
    when the number of its genres in the list equals the length of the list)."""
    cur.execute(
        f"""SELECT m.movie_id
            FROM movie m
            JOIN movie_genre mg ON mg.movie_id = m.movie_id
            JOIN genre g ON g.genre_id = mg.genre_id
            WHERE g.name IN ({", ".join(["%s"] * len(genre_names))})
              AND m.vote_count >= %s AND m.release_date <= CURDATE()
            GROUP BY m.movie_id
            HAVING COUNT(*) = %s
            ORDER BY m.movie_id""",
        (*genre_names, MIN_VOTES, len(genre_names)))
    return [r["movie_id"] for r in cur.fetchall()]


def pool(cur, cache, taste):
    """The movies that fit a taste; falls back to its first genre alone when the combination is rare."""
    if taste not in cache:
        ids = movies_with_all(cur, taste)
        cache[taste] = ids if len(ids) >= 15 else movies_with_all(cur, taste[:1])
    return cache[taste]


def plan_users(rng, cur):
    """Each user as a dict: username, likes (movie ids), dislikes, extra (3-star) movies, favorite genre names,
    countries, min_rating and how many ratings and saved movies to make."""
    cache = {}
    cur.execute("SELECT movie_id FROM movie WHERE vote_count >= %s AND release_date <= CURDATE() ORDER BY movie_id",
                (MIN_VOTES,))
    everything = [r["movie_id"] for r in cur.fetchall()]
    horror, romance = set(pool(cur, cache, ("Horror",))), set(pool(cur, cache, ("Romance",)))
    users = [
        {"username": "fake_horror_romance", "likes": [sorted(horror - romance), sorted(romance - horror)],
         "dislikes": pool(cur, cache, ("Comedy", "Family")), "genres": ["Horror", "Romance"],
         "countries": [], "min_rating": None, "n_ratings": 30, "n_saved": 8},
        {"username": "fake_scifi_fan", "likes": [pool(cur, cache, ("Sci-fi",))],
         "dislikes": pool(cur, cache, ("Romance", "Drama")), "genres": ["Sci-fi"],
         "countries": ["US"], "min_rating": 6.5, "n_ratings": 25, "n_saved": 6},
        {"username": "fake_new_user", "likes": [], "dislikes": [], "genres": ["Animation", "Comedy", "Fantasy"],
         "countries": [], "min_rating": None, "n_ratings": 0, "n_saved": 0},
    ]
    usable = [t for t in TASTES if len(pool(cur, cache, t)) >= 25]  # rare tastes can't fill 20-60 ratings
    for name in NAMES:
        tastes = rng.sample(usable, min(rng.randint(1, 3), len(usable)))  # a --sample database has few tastes
        liked_genres = {g for t in tastes for g in t}
        others = [t for t in usable if not liked_genres & set(t)]
        avoided = rng.choice(others) if others else ()
        users.append({
            "username": f"fake_{name}", "likes": [pool(cur, cache, t) for t in tastes],
            "dislikes": pool(cur, cache, avoided) if avoided else [], "genres": sorted(liked_genres),
            "countries": rng.sample(COUNTRIES, rng.randint(1, 2)) if rng.random() < 0.3 else [],
            "min_rating": rng.choice([6.0, 6.5, 7.0]) if rng.random() < 0.3 else None,
            "n_ratings": rng.randint(20, 60), "n_saved": rng.randint(5, 15),
        })
    for u in users:
        u["everything"] = everything
    return users


def make_rows(rng, user, now):
    """(ratings, saved) for one user: ratings as (movie_id, stars, review, when), saved as (movie_id, when).
    About 75% of ratings are 4-5 stars on movies from their tastes, 10% are 3 stars on anything, and 15% are
    1-2 stars on a genre they avoid. Saved movies are unrated movies from their tastes."""
    def when():
        return now - timedelta(days=rng.randint(0, 364), seconds=rng.randint(0, 86399))

    def review(stars):
        return rng.choice(REVIEWS[stars]) if rng.random() < 0.4 else None

    rated, ratings = set(), []

    def rate(candidates, count, stars_choices):
        fresh = [m for m in candidates if m not in rated]
        for movie_id in rng.sample(fresh, min(count, len(fresh))):
            stars = rng.choice(stars_choices)
            rated.add(movie_id)
            ratings.append((movie_id, stars, review(stars), when()))

    n = user["n_ratings"]
    n_liked, n_meh = round(n * 0.75), round(n * 0.10)
    for i, likes in enumerate(user["likes"]):  # split the liked ratings evenly across tastes
        rate(likes, n_liked // len(user["likes"]) + (1 if i < n_liked % len(user["likes"]) else 0), [5, 5, 4])
    liked_any = {m for likes in user["likes"] for m in likes}
    if n:
        rate(user["everything"], n_meh, [3])
        rate([m for m in user["dislikes"] if m not in liked_any], n - n_liked - n_meh, [1, 2, 2])

    liked = sorted(liked_any - rated)
    saved = [(m, when()) for m in rng.sample(liked, min(user["n_saved"], len(liked)))]
    return ratings, saved


def seed(conn, reset=False):
    """Create the fake users. With reset, delete the existing ones first; without it, do nothing if they exist."""
    rng = random.Random(SEED)
    now = datetime.now().replace(microsecond=0)
    with conn.cursor() as cur:
        cur.execute(r"SELECT COUNT(*) AS n FROM users WHERE username LIKE 'fake\_%'")
        if cur.fetchone()["n"]:
            if not reset:
                print("  fake users already exist (use --reset to recreate them)")
                return
            cur.execute(r"DELETE FROM users WHERE username LIKE 'fake\_%'")

        cur.execute("SELECT genre_id, name FROM genre")
        genre_id = {r["name"]: r["genre_id"] for r in cur.fetchall()}
        counts = {"users": 0, "ratings": 0, "saved": 0}
        password_hash = auth.hash_password(DEMO_PASSWORD)  # hashed once and shared: each hash takes ~0.1 s
        for user in plan_users(rng, cur):
            cur.execute("INSERT INTO users (username, password_hash, min_rating, created_at) VALUES (%s, %s, %s, %s)",
                        (user["username"], password_hash, user["min_rating"], now - timedelta(days=365)))
            user_id = cur.lastrowid
            ratings, saved = make_rows(rng, user, now)
            cur.executemany(
                "INSERT INTO rating (user_id, movie_id, rating, review, created_at, updated_at)"
                " VALUES (%s, %s, %s, %s, %s, %s)",
                [(user_id, m, stars, text, at, at) for m, stars, text, at in ratings])
            cur.executemany("INSERT INTO saved (user_id, movie_id, saved_at) VALUES (%s, %s, %s)",
                            [(user_id, m, at) for m, at in saved])
            cur.executemany("INSERT INTO user_genre_pref (user_id, genre_id) VALUES (%s, %s)",
                            [(user_id, genre_id[g]) for g in user["genres"]])
            cur.executemany("INSERT INTO user_country_pref (user_id, code) VALUES (%s, %s)",
                            [(user_id, c) for c in user["countries"]])
            counts["users"] += 1
            counts["ratings"] += len(ratings)
            counts["saved"] += len(saved)
    conn.commit()
    print(f"  fake users: {counts['users']} users, {counts['ratings']} ratings, {counts['saved']} saved movies")


def main():
    from movierec import config, db

    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--reset", action="store_true", help="delete the fake users first, then recreate them")
    parser.add_argument("--database", help="seed this database instead of the one in config.ini")
    args = parser.parse_args()
    if config.MYSQL is None:
        sys.exit("No config.ini: run scripts/setup_db.py first.")
    if args.database:
        config.MYSQL["database"] = args.database
    with db.connect() as conn:
        seed(conn, args.reset)


if __name__ == "__main__":
    main()
