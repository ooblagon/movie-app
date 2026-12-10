"""Engine tests from CLAUDE.md section 12. Plain arrays, no MySQL."""
import time
from datetime import date

import numpy as np
import pytest

from movierec.engine import UserInput, build_catalog, recommend
from movierec.engine import catalog as catalog_module

GENRES = {  # TMDb's movie genres as data/genre.csv.gz has them
    28: "Action", 12: "Adventure", 16: "Animation", 35: "Comedy", 80: "Crime", 99: "Documentary", 18: "Drama",
    10751: "Family", 14: "Fantasy", 36: "History", 27: "Horror", 10402: "Music", 9648: "Mystery",
    10749: "Romance", 878: "Sci-fi", 53: "Thriller", 10752: "War", 37: "Western",
}

HORROR, ROMANCE, COMEDY, WAR, WESTERN = 27, 10749, 35, 10752, 37
GENRE_ROWS = [{"genre_id": g, "name": n} for g, n in GENRES.items()]


def make_catalog(genre_lists, countries=None, release_dates=None, seed=0):
    """Movie i+1 gets genre_lists[i]; votes and averages are random but fixed."""
    rng = np.random.default_rng(seed)
    n = len(genre_lists)
    movies = [{"movie_id": i + 1, "vote_average": float(rng.uniform(5, 9)), "vote_count": int(rng.integers(50, 5000)),
               "release_date": release_dates[i] if release_dates else date(2010, 1, 1), "adult": False}
              for i in range(n)]
    movie_genres = [{"movie_id": i + 1, "genre_id": g} for i, gs in enumerate(genre_lists) for g in gs]
    movie_countries = [{"movie_id": i + 1, "code": c} for i, cs in enumerate(countries or [["US"]] * n) for c in cs]
    return build_catalog(movies, movie_genres, movie_countries, GENRE_ROWS)


def random_genre_lists(n, rng):
    all_genres = np.array(sorted(GENRES))
    return [list(rng.choice(all_genres, size=rng.integers(1, 4), replace=False)) for _ in range(n)]


# Movies 1-40 are pure Horror, 41-80 pure Romance, the rest have 1-3 random genres.
CAT = make_catalog([[HORROR]] * 40 + [[ROMANCE]] * 40 + random_genre_lists(2920, np.random.default_rng(1)))
HORROR_FANS = {i: 5 for i in range(1, 11)}
ROMANCE_FANS = {i: 5 for i in range(41, 51)}


def genres_of(movie_id, cat=CAT):
    row = cat.rows([movie_id])[0]
    return set(cat.genre_ids[cat.X[row] > 0].tolist())


def picks(result):
    return [mid for t in result["tastes"] for mid, _ in t["picks"]]


def test_one_taste():
    result = recommend(CAT, UserInput(ratings=HORROR_FANS))
    assert len(result["tastes"]) == 1
    assert result["tastes"][0]["label"].startswith("Horror")
    assert len(picks(result)) == 100
    assert all(HORROR in genres_of(m) for m in picks(result))


def test_two_divergent_tastes_split_evenly_without_hybrids_on_top():
    result = recommend(CAT, UserInput(ratings=HORROR_FANS | ROMANCE_FANS))
    tastes = {t["label"]: t["picks"] for t in result["tastes"]}
    assert set(tastes) == {"Horror", "Romance"}
    assert len(tastes["Horror"]) == len(tastes["Romance"]) == 50
    assert all(genres_of(m) == {HORROR} for m, _ in tastes["Horror"][:10])
    assert all(genres_of(m) == {ROMANCE} for m, _ in tastes["Romance"][:10])


def test_dislikes_push_similar_movies_down():
    # Small catalog, so every candidate is picked and scores can be compared: 1-30 Horror, 31-60 Horror+Comedy
    cat = make_catalog([[HORROR]] * 30 + [[HORROR, COMEDY]] * 30)
    disliked, others = range(31, 36), range(36, 61)
    before = recommend(cat, UserInput(ratings=HORROR_FANS))
    after = recommend(cat, UserInput(ratings=HORROR_FANS | {m: 1 for m in disliked}))
    score_before, score_after = dict(before["tastes"][0]["picks"]), dict(after["tastes"][0]["picks"])
    drop = {m: score_before[m] - score_after[m] for m in score_after}
    assert all(drop[m] > 0 for m in others)
    # Pure Horror shares a genre with the dislikes, so it loses a little too, but much less
    assert min(drop[m] for m in others) > max(drop[h] for h in range(11, 31))

    # On the big catalog the effect is strong enough to drop them from the top 100 altogether
    horror_comedies = [m for m in range(81, 3001) if {HORROR, COMEDY} <= genres_of(m)]
    top_before = set(picks(recommend(CAT, UserInput(ratings=HORROR_FANS))))
    top_after = set(picks(recommend(CAT, UserInput(ratings=HORROR_FANS | {m: 1 for m in horror_comedies[:5]}))))
    assert len(top_after & set(horror_comedies)) < len(top_before & set(horror_comedies))


def test_rated_saved_watched_dismissed_never_recommended_and_no_duplicates():
    user = UserInput(ratings=HORROR_FANS | {11: 2, 12: 3}, saved={13, 14}, watched={17, 18}, dismissed={15, 16})
    result = picks(recommend(CAT, user))
    assert not set(result) & (set(user.ratings) | user.saved | user.watched | user.dismissed)
    assert len(result) == len(set(result))


def test_liked_movies_make_tastes_without_stars():
    # Two horror picks and two romance picks: each pair weighs 2.0 (>= min_taste_weight), so two tastes
    result = recommend(CAT, UserInput(liked={1, 2, 41, 42}))
    assert {t["label"] for t in result["tastes"]} == {"Horror", "Romance"}
    assert not {1, 2, 41, 42} & set(picks(result))  # picks are never recommended back
    assert all(set(t["because"]) <= {1, 2, 41, 42} for t in result["tastes"])


def test_a_rating_overrides_a_like():
    # Liked, then rated 1 star: the dislike wins, so the user has no horror taste left
    result = recommend(CAT, UserInput(liked={1, 2}, ratings={1: 1, 2: 1}, saved=set(range(41, 45))))
    assert [t["label"] for t in result["tastes"]] == ["Romance"]


def test_deterministic():
    user = UserInput(ratings=HORROR_FANS | ROMANCE_FANS | {100: 1}, saved={200}, favorite_genres=[WAR])
    assert recommend(CAT, user) == recommend(CAT, user)


def test_favorite_genres_cold_start_then_ignored_after_ten_ratings():
    cold = recommend(CAT, UserInput(favorite_genres=[COMEDY, WAR, WESTERN]))
    assert sorted(t["label"] for t in cold["tastes"]) == ["Comedy", "War", "Western"]
    assert [len(t["picks"]) for t in cold["tastes"]] == [34, 33, 33]

    warm = recommend(CAT, UserInput(ratings=HORROR_FANS, favorite_genres=[COMEDY, WAR, WESTERN]))
    assert [t["label"] for t in warm["tastes"]] == ["Horror"]


def test_nine_ratings_still_use_favorites():
    nine = {i: 5 for i in range(1, 10)}
    result = recommend(CAT, UserInput(ratings=nine, favorite_genres=[WAR]))
    assert {t["label"] for t in result["tastes"]} == {"Horror", "War"}


def test_no_input_returns_top_quality():
    result = recommend(CAT, UserInput())
    assert [t["label"] for t in result["tastes"]] == ["Popular"]
    scores = [s for _, s in result["tastes"][0]["picks"]]
    assert len(scores) == 100 and scores == sorted(scores, reverse=True)


def test_narrow_taste_gives_leftover_slots_to_others():
    cat = make_catalog([[HORROR]] * 200 + [[ROMANCE]] * 5)
    user = UserInput(ratings=HORROR_FANS | {201: 5, 202: 5})  # Romance taste: weight 2, 3 movies left
    tastes = {t["label"]: t["picks"] for t in recommend(cat, user)["tastes"]}
    assert len(tastes["Romance"]) == 3
    assert len(tastes["Horror"]) == 97


def test_filters_that_leave_almost_nothing_dont_error():
    countries = [["FR"] if i % 500 == 0 else ["US"] for i in range(3000)]
    cat = make_catalog([[HORROR]] * 40 + [[ROMANCE]] * 40 + random_genre_lists(2920, np.random.default_rng(1)),
                       countries=countries)
    result = picks(recommend(cat, UserInput(ratings=HORROR_FANS | ROMANCE_FANS, countries=["FR"])))
    assert len(result) <= 6
    assert all("FR" in cat.country_code[cat.country_row == cat.rows([m])[0]] for m in result)
    assert picks(recommend(cat, UserInput(ratings=HORROR_FANS, min_rating=9.9))) == []


def test_min_rating_filter():
    result = picks(recommend(CAT, UserInput(ratings=HORROR_FANS, min_rating=8.0)))
    assert result and all(CAT.vote_average[CAT.rows([m])[0]] >= 8.0 for m in result)


def test_streaming_services_filter():
    streaming = set(range(11, 31)) | set(range(41, 61))  # some Horror and some Romance movies
    result = picks(recommend(CAT, UserInput(ratings={**HORROR_FANS, **ROMANCE_FANS}, on_services=streaming)))
    assert result and set(result) <= streaming
    assert picks(recommend(CAT, UserInput(ratings=HORROR_FANS, on_services=set()))) == []  # nothing streams


def test_upcoming_ignores_streaming_services():
    today = date(2026, 1, 1)
    dates = [date(2025, 6, 1), date(2026, 6, 1)] * 50
    cat = make_catalog([[HORROR]] * 100, release_dates=dates)
    user = UserInput(favorite_genres=[HORROR], on_services={1})  # only a released movie streams
    assert len(picks(recommend(cat, user, upcoming=True, slots=20, today=today))) == 20


def test_upcoming_only_future():
    today = date(2026, 1, 1)
    dates = [date(2025, 6, 1), date(2026, 6, 1)] * 50
    cat = make_catalog([[HORROR]] * 100, release_dates=dates)
    result = picks(recommend(cat, UserInput(favorite_genres=[HORROR]), upcoming=True, slots=20, today=today))
    assert len(result) == 20
    assert all(dates[m - 1] > today for m in result)


def test_cache_round_trip(tmp_path):
    path = tmp_path / "catalog.npz"
    catalog_module.save(CAT, "v1", path)
    assert catalog_module.load_cached("v2", path) is None
    loaded = catalog_module.load_cached("v1", path)
    user = UserInput(ratings=HORROR_FANS | ROMANCE_FANS)
    assert recommend(loaded, user) == recommend(CAT, user)


@pytest.fixture(scope="module")
def big_catalog():
    rng = np.random.default_rng(2)
    return make_catalog(random_genre_lists(200_000, rng), seed=3)


def test_full_run_under_100ms(big_catalog):
    user = UserInput(ratings={i: 5 if i % 3 else 1 for i in range(1, 40)}, saved=set(range(40, 50)),
                     favorite_genres=[HORROR, ROMANCE], countries=["US"])
    recommend(big_catalog, user)  # warm-up
    best = min(_timed(lambda: recommend(big_catalog, user)) for _ in range(3))
    assert best < 0.1, f"{best * 1000:.0f} ms"


def _timed(fn):
    start = time.perf_counter()
    fn()
    return time.perf_counter() - start
