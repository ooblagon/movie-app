"""Edge cases for the API contract, run against the in-memory fake data (no MySQL needed).

Users 1-3 are fake_horror_romance, fake_scifi_fan and fake_new_user (see services/fake_data.py).
"""
from datetime import date

import pytest

UNKNOWN_USER = 999
UNKNOWN_MOVIE = 999


def movie_ids(items):
    return [m["movie_id"] for m in items]


def all_recommended(recs):
    return [m["movie_id"] for t in recs["tastes"] for m in t["movies"]]


# --- health, login, users -----------------------------------------------------------------------------------

def test_health(client):
    assert client.get("/health").json() == {"api": "ok", "db": False}


def test_login_creates_then_reuses(client):
    first = client.post("/login", json={"username": "new_person"}).json()
    again = client.post("/login", json={"username": "new_person"}).json()
    assert first["created"] is True and again["created"] is False
    assert first["user_id"] == again["user_id"]
    assert "new_person" in [u["username"] for u in client.get("/users").json()]


def test_login_existing_fake_user(client):
    assert client.post("/login", json={"username": "fake_scifi_fan"}).json() == \
        {"user_id": 2, "username": "fake_scifi_fan", "created": False}


@pytest.mark.parametrize("username", ["ab", "x" * 31, "has space", "semi;colon", "' OR 1=1 --", "émile", ""])
def test_login_rejects_bad_usernames(client, username):
    assert client.post("/login", json={"username": username}).status_code == 422


def test_login_accepts_boundary_lengths(client):
    assert client.post("/login", json={"username": "abc"}).status_code == 200
    assert client.post("/login", json={"username": "x" * 30}).status_code == 200


@pytest.mark.parametrize("method,path", [
    ("get", "/users/{u}/preferences"),
    ("get", "/users/{u}/ratings"),
    ("get", "/users/{u}/watchlist"),
    ("get", "/users/{u}/recommendations"),
    ("post", "/users/{u}/recommendations"),
    ("get", "/users/{u}/upcoming"),
    ("put", "/users/{u}/watchlist/1"),
    ("delete", "/users/{u}/ratings/1"),
    ("post", "/users/{u}/recommendations/1/dismiss"),
    ("get", "/movies?user_id={u}"),
    ("get", "/movies/1?user_id={u}"),
])
def test_unknown_user_is_404(client, method, path):
    r = getattr(client, method)(path.format(u=UNKNOWN_USER))
    assert r.status_code == 404
    assert r.json() == {"detail": "Unknown user"}


def test_non_integer_user_id_is_422(client):
    assert client.get("/users/abc/ratings").status_code == 422


# --- preferences ---------------------------------------------------------------------------------------------

def test_preferences_round_trip(client):
    prefs = {"genre_ids": [35, 18], "country_codes": ["FR"], "min_rating": 6.5}
    put = client.put("/users/3/preferences", json=prefs).json()
    assert put == {"genre_ids": [18, 35], "country_codes": ["FR"], "min_rating": 6.5}
    assert client.get("/users/3/preferences").json() == put


def test_preferences_dedupe_and_clear(client):
    assert client.put("/users/1/preferences", json={"genre_ids": [27, 27]}).json()["genre_ids"] == [27]
    cleared = client.put("/users/1/preferences", json={}).json()
    assert cleared == {"genre_ids": [], "country_codes": [], "min_rating": None}


def test_new_user_has_empty_preferences(client):
    user_id = client.post("/login", json={"username": "blank_slate"}).json()["user_id"]
    assert client.get(f"/users/{user_id}/preferences").json() == \
        {"genre_ids": [], "country_codes": [], "min_rating": None}


@pytest.mark.parametrize("bad", [{"min_rating": -0.1}, {"min_rating": 10.5}, {"genre_ids": "27"}])
def test_preferences_invalid_is_422(client, bad):
    assert client.put("/users/1/preferences", json=bad).status_code == 422


@pytest.mark.parametrize("bad", [{"genre_ids": [12345]}, {"country_codes": ["ZZ"]}])
def test_preferences_unknown_ids_are_404(client, bad):
    assert client.put("/users/1/preferences", json=bad).status_code == 404
    assert client.get("/users/1/preferences").json()["genre_ids"] == [27, 10749]  # unchanged


# --- ratings -------------------------------------------------------------------------------------------------

def test_rating_put_twice_leaves_one_row(client):
    client.put("/users/3/ratings/9", json={"stars": 2})
    r = client.put("/users/3/ratings/9", json={"stars": 5, "review_text": "Changed my mind"})
    assert r.status_code == 200 and r.json()["stars"] == 5
    rows = client.get("/users/3/ratings").json()
    assert movie_ids(rows) == [9]
    assert rows[0]["user_stars"] == 5 and rows[0]["review_text"] == "Changed my mind"


@pytest.mark.parametrize("stars", [0, 6, -1, 3.5, "five", None])
def test_rating_invalid_stars_is_422(client, stars):
    assert client.put("/users/3/ratings/9", json={"stars": stars}).status_code == 422


def test_rating_unknown_movie_is_404(client):
    assert client.put(f"/users/3/ratings/{UNKNOWN_MOVIE}", json={"stars": 4}).status_code == 404


def test_rating_delete_is_idempotent(client):
    assert client.delete("/users/1/ratings/1").status_code == 204
    assert client.delete("/users/1/ratings/1").status_code == 204
    assert 1 not in movie_ids(client.get("/users/1/ratings").json())


def test_ratings_newest_first(client):
    client.put("/users/1/ratings/7", json={"stars": 4})
    assert movie_ids(client.get("/users/1/ratings").json())[0] == 7


# --- watchlist -----------------------------------------------------------------------------------------------

def test_watchlist_put_is_idempotent(client):
    assert client.put("/users/3/watchlist/12").status_code == 204
    assert client.put("/users/3/watchlist/12").status_code == 204
    assert movie_ids(client.get("/users/3/watchlist").json()) == [12]


def test_watchlist_unknown_movie_is_404(client):
    assert client.put(f"/users/3/watchlist/{UNKNOWN_MOVIE}").status_code == 404


def test_watchlist_delete_and_is_saved_flag(client):
    assert client.get("/movies/3?user_id=1").json()["is_saved"] is True
    assert client.delete("/users/1/watchlist/3").status_code == 204
    assert client.delete("/users/1/watchlist/3").status_code == 204
    assert client.get("/movies/3?user_id=1").json()["is_saved"] is False


# --- browse --------------------------------------------------------------------------------------------------

def test_browse_paging_covers_everything_once(client):
    seen, offset = [], 0
    while offset is not None:
        page = client.get(f"/movies?limit=5&offset={offset}").json()
        seen += movie_ids(page["items"])
        offset = page["next_offset"]
    total = len(client.get("/movies?limit=50").json()["items"])
    assert len(seen) == len(set(seen)) == total


def test_browse_last_page_has_null_next_offset(client):
    assert client.get("/movies?limit=50").json()["next_offset"] is None
    assert client.get("/movies?offset=10000").json() == {"items": [], "next_offset": None}


@pytest.mark.parametrize("query", ["limit=0", "limit=51", "offset=-1", "sort=vote_count", "sort=title;DROP",
                                   "min_rating=11", "country=usa", "country=us", "genre_id=abc"])
def test_browse_invalid_params_are_422(client, query):
    assert client.get(f"/movies?{query}").status_code == 422


def test_browse_filters(client):
    horror = client.get("/movies?genre_id=27&limit=50").json()["items"]
    assert horror and all("Horror" in m["genres"] for m in horror)

    korean = movie_ids(client.get("/movies?country=KR").json()["items"])
    assert sorted(korean) == [4, 13]

    good = client.get("/movies?min_rating=8.4&limit=50").json()["items"]
    assert good and all(m["vote_average"] >= 8.4 for m in good)

    years = client.get("/movies?year_from=2016&year_to=2017&limit=50").json()["items"]
    assert years and all(m["release_date"][:4] in ("2016", "2017") for m in years)


def test_browse_no_matches(client):
    assert client.get("/movies?year_from=2020&year_to=2010").json()["items"] == []
    assert client.get("/movies?q=zzzzzz").json()["items"] == []


def test_browse_title_search_is_case_insensitive(client):
    assert movie_ids(client.get("/movies?q=INTERSTELLAR").json()["items"]) == [9]


@pytest.mark.parametrize("q", ["' OR 1=1 --", "%", "_", "\\", "'; DROP TABLE movie; --"])
def test_browse_injection_text_is_just_text(client, q):
    r = client.get("/movies", params={"q": q})
    assert r.status_code == 200 and r.json()["items"] == []


def test_browse_sorts(client):
    def first(sort):
        return client.get(f"/movies?sort={sort}&limit=1").json()["items"][0]["movie_id"]
    assert first("popularity") == 9
    assert first("title") == 7  # Amélie
    dates = [m["release_date"] for m in client.get("/movies?sort=release_date&limit=50").json()["items"]]
    assert dates[-1] is None  # undated movies go last
    assert dates[:-1] == sorted(dates[:-1], reverse=True)


def test_browse_user_fields(client):
    anon = client.get("/movies/1").json()
    mine = client.get("/movies/1?user_id=1").json()
    assert anon["user_stars"] is None and anon["is_saved"] is False
    assert mine["user_stars"] == 5


def test_movie_detail_shape(client):
    m = client.get("/movies/8").json()
    assert m["countries"] == ["Japan"] and m["original_language"] == "ja"
    assert set(m) >= {"overview", "popularity", "genres", "poster_url", "is_saved", "user_stars"}
    assert client.get(f"/movies/{UNKNOWN_MOVIE}").status_code == 404


def test_movie_without_genres_or_date(client):
    m = client.get("/movies/18").json()
    assert m["genres"] == [] and m["release_date"] is None


# --- recommendations -----------------------------------------------------------------------------------------

def test_recommendations_exclude_rated_saved_dismissed(client):
    client.post("/users/1/recommendations/4/dismiss")
    recs = all_recommended(client.post("/users/1/recommendations").json())
    assert not {1, 2, 5, 6, 3, 4} & set(recs)  # rated: 1 2 5 6, saved: 3, dismissed: 4
    assert len(recs) == len(set(recs))  # no duplicates across tastes


def test_recommendations_one_taste_per_favorite_genre(client):
    recs = client.get("/users/3/recommendations").json()
    assert sorted(t["label"] for t in recs["tastes"]) == ["Animation", "Comedy", "Fantasy"]


def test_recommendations_skip_unreleased_and_low_votes(client):
    client.put("/users/3/preferences", json={"genre_ids": [27, 878, 18]})
    recs = all_recommended(client.post("/users/3/recommendations").json())
    assert not {17, 18, 19, 20, 21} & set(recs)


def test_recommendations_respect_min_rating_and_country(client):
    client.put("/users/3/preferences", json={"genre_ids": [18], "country_codes": ["JP"], "min_rating": 8.5})
    assert all_recommended(client.post("/users/3/recommendations").json()) == [8]


def test_get_reuses_latest_run_and_post_makes_new(client):
    a = client.get("/users/1/recommendations").json()
    b = client.get("/users/1/recommendations").json()
    c = client.post("/users/1/recommendations").json()
    assert a["run_id"] == b["run_id"] != c["run_id"]


def test_dismiss_hides_from_latest_run(client):
    run = client.get("/users/1/recommendations").json()
    target = all_recommended(run)[0]
    assert client.post(f"/users/1/recommendations/{target}/dismiss").status_code == 204
    assert target not in all_recommended(client.get("/users/1/recommendations").json())


def test_dismiss_unknown_movie_is_404(client):
    assert client.post(f"/users/1/recommendations/{UNKNOWN_MOVIE}/dismiss").status_code == 404


def test_user_with_no_input_gets_popular(client):
    user_id = client.post("/login", json={"username": "cold_start"}).json()["user_id"]
    recs = client.get(f"/users/{user_id}/recommendations").json()
    assert [t["label"] for t in recs["tastes"]] == ["Popular"] and recs["tastes"][0]["movies"]


def test_recommendation_scores_present(client):
    movies = client.get("/users/1/recommendations").json()["tastes"][0]["movies"]
    assert all(0 <= m["score"] <= 1 for m in movies)


# --- upcoming ------------------------------------------------------------------------------------------------

def test_upcoming_only_future_and_soonest_first(client):
    client.put("/users/3/preferences", json={})  # no filters
    dates = [m["release_date"] for m in client.get("/users/3/upcoming").json()]
    assert dates and all(d > date.today().isoformat() for d in dates)
    assert dates == sorted(dates)


def test_upcoming_matches_genres_and_respects_limit(client):
    assert movie_ids(client.get("/users/1/upcoming").json()) == [19, 21]  # horror, romance
    assert len(client.get("/users/1/upcoming?limit=1").json()) == 1
    assert client.get("/users/1/upcoming?limit=0").status_code == 422


def test_upcoming_excludes_saved(client):
    client.put("/users/1/watchlist/19")
    assert 19 not in movie_ids(client.get("/users/1/upcoming").json())
