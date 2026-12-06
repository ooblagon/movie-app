"""Edge cases for the API contract, run against the in-memory fake data (no MySQL needed).

Users 1-3 are fake_horror_romance, fake_scifi_fan and fake_new_user (see services/fake_data.py).
Movies 19-21 are unreleased.
"""
from datetime import date

import pytest

UNKNOWN_USER = 999
UNKNOWN_MOVIE = 999
TODAY = date.today().isoformat()


def movie_ids(items):
    return [m["movie_id"] for m in items]


def all_recommended(recs):
    return [m["movie_id"] for t in recs["tastes"] for m in t["movies"]]


# --- health, sign up, log in, users --------------------------------------------------------------------------

def test_health(client):
    assert client.get("/api/health").json() == {"api": "ok", "db": False}


def test_signup_then_login(client):
    r = client.post("/api/users", json={"username": "new_person"})
    assert r.status_code == 201
    user = r.json()
    assert client.post("/api/login", json={"username": "new_person"}).json() == user
    assert "new_person" in [u["username"] for u in client.get("/api/users").json()]


def test_signup_taken_username_is_409(client):
    assert client.post("/api/users", json={"username": "fake_scifi_fan"}).status_code == 409


def test_login_unknown_username_is_404(client):
    assert client.post("/api/login", json={"username": "nobody_here"}).status_code == 404


def test_login_takes_no_password(client):
    r = client.post("/api/login", json={"username": "fake_scifi_fan", "password": "ignored"})
    assert r.json() == {"user_id": 2, "username": "fake_scifi_fan"}


@pytest.mark.parametrize("username", ["ab", "x" * 31, "has space", "semi;colon", "' OR 1=1 --", "émile", ""])
def test_bad_usernames_are_422(client, username):
    assert client.post("/api/users", json={"username": username}).status_code == 422
    assert client.post("/api/login", json={"username": username}).status_code == 422


def test_username_boundary_lengths(client):
    assert client.post("/api/users", json={"username": "abc"}).status_code == 201
    assert client.post("/api/users", json={"username": "x" * 30}).status_code == 201


def test_delete_account_removes_everything(client):
    assert client.delete("/api/users/1").status_code == 204
    assert client.get("/api/users/1/ratings").status_code == 404
    assert 1 not in [u["user_id"] for u in client.get("/api/users").json()]
    assert client.get("/api/movies/1").json()["rating_count"] == 0  # their rating no longer counts
    assert client.post("/api/login", json={"username": "fake_horror_romance"}).status_code == 404


@pytest.mark.parametrize("method,path", [
    ("get", "/api/users/{u}/preferences"),
    ("get", "/api/users/{u}/ratings"),
    ("get", "/api/users/{u}/saved"),
    ("get", "/api/users/{u}/recommendations"),
    ("post", "/api/users/{u}/recommendations"),
    ("get", "/api/users/{u}/upcoming"),
    ("delete", "/api/users/{u}"),
    ("delete", "/api/users/{u}/saved/1"),
    ("delete", "/api/users/{u}/ratings/1"),
    ("post", "/api/users/{u}/recommendations/1/dismiss"),
    ("get", "/api/movies?user_id={u}"),
    ("get", "/api/movies/1?user_id={u}"),
    ("get", "/api/movies/trending?user_id={u}"),
    ("get", "/api/movies/upcoming?user_id={u}"),
    ("get", "/api/movies/search?q=a&user_id={u}"),
    ("get", "/api/movies/1/similar?user_id={u}"),
])
def test_unknown_user_is_404(client, method, path):
    r = getattr(client, method)(path.format(u=UNKNOWN_USER))
    assert r.status_code == 404
    assert r.json() == {"detail": "Unknown user"}


def test_unknown_user_save_is_404(client):
    assert client.post(f"/api/users/{UNKNOWN_USER}/saved", json={"movie_id": 1}).status_code == 404


def test_non_integer_user_id_is_422(client):
    assert client.get("/api/users/abc/ratings").status_code == 422


# --- preferences ---------------------------------------------------------------------------------------------

def test_preferences_round_trip(client):
    prefs = {"genre_ids": [35, 18], "country_codes": ["FR"], "min_rating": 6.5}
    put = client.put("/api/users/3/preferences", json=prefs).json()
    assert put == {"genre_ids": [18, 35], "country_codes": ["FR"], "min_rating": 6.5}
    assert client.get("/api/users/3/preferences").json() == put


def test_preferences_dedupe_and_clear(client):
    assert client.put("/api/users/1/preferences", json={"genre_ids": [27, 27]}).json()["genre_ids"] == [27]
    cleared = client.put("/api/users/1/preferences", json={}).json()
    assert cleared == {"genre_ids": [], "country_codes": [], "min_rating": None}


def test_new_user_has_empty_preferences(client):
    user_id = client.post("/api/users", json={"username": "blank_slate"}).json()["user_id"]
    assert client.get(f"/api/users/{user_id}/preferences").json() == \
        {"genre_ids": [], "country_codes": [], "min_rating": None}


@pytest.mark.parametrize("bad", [{"min_rating": -0.1}, {"min_rating": 10.5}, {"genre_ids": "27"}])
def test_preferences_invalid_is_422(client, bad):
    assert client.put("/api/users/1/preferences", json=bad).status_code == 422


@pytest.mark.parametrize("bad", [{"genre_ids": [12345]}, {"country_codes": ["ZZ"]}, {"genre_ids": [10770]}])
def test_preferences_unknown_ids_are_404(client, bad):
    assert client.put("/api/users/1/preferences", json=bad).status_code == 404
    assert client.get("/api/users/1/preferences").json()["genre_ids"] == [27, 10749]  # unchanged


# --- ratings -------------------------------------------------------------------------------------------------

def test_rating_put_twice_leaves_one_row(client):
    client.put("/api/users/3/ratings/9", json={"rating": 2})
    r = client.put("/api/users/3/ratings/9", json={"rating": 5, "review": "Changed my mind"})
    assert r.status_code == 200
    assert set(r.json()) == {"movie_id", "rating", "review", "updated_at"} and r.json()["rating"] == 5
    rows = client.get("/api/users/3/ratings").json()
    assert movie_ids(rows) == [9]
    assert rows[0]["user_stars"] == 5 and rows[0]["review"] == "Changed my mind"


@pytest.mark.parametrize("rating", [0, 6, -1, 3.5, "five", None])
def test_rating_invalid_value_is_422(client, rating):
    assert client.put("/api/users/3/ratings/9", json={"rating": rating}).status_code == 422


def test_review_max_500_chars(client):
    assert client.put("/api/users/3/ratings/9", json={"rating": 4, "review": "x" * 500}).status_code == 200
    assert client.put("/api/users/3/ratings/9", json={"rating": 4, "review": "x" * 501}).status_code == 422


def test_rating_unknown_movie_is_404(client):
    assert client.put(f"/api/users/3/ratings/{UNKNOWN_MOVIE}", json={"rating": 4}).status_code == 404


def test_rating_unreleased_movie_is_400(client):
    r = client.put("/api/users/3/ratings/19", json={"rating": 4})
    assert r.status_code == 400 and "isn't out yet" in r.json()["detail"]
    assert client.get("/api/users/3/ratings").json() == []


def test_rating_movie_without_date_is_allowed(client):
    assert client.put("/api/users/3/ratings/18", json={"rating": 3}).status_code == 200


def test_rating_delete_is_idempotent(client):
    assert client.delete("/api/users/1/ratings/1").status_code == 204
    assert client.delete("/api/users/1/ratings/1").status_code == 204
    assert 1 not in movie_ids(client.get("/api/users/1/ratings").json())


def test_ratings_newest_first(client):
    client.put("/api/users/1/ratings/7", json={"rating": 4})
    assert movie_ids(client.get("/api/users/1/ratings").json())[0] == 7


def test_community_rating(client):
    m = client.get("/api/movies/5").json()  # rated 5 by user 1 and 2 by user 2
    assert m["avg_rating"] == 3.5 and m["rating_count"] == 2
    client.put("/api/users/3/ratings/5", json={"rating": 5})
    m = client.get("/api/movies/5").json()
    assert m["avg_rating"] == 4.0 and m["rating_count"] == 3
    unrated = client.get("/api/movies/12").json()
    assert unrated["avg_rating"] is None and unrated["rating_count"] == 0


# --- saved ---------------------------------------------------------------------------------------------------

def test_save_twice_is_idempotent(client):
    assert client.post("/api/users/3/saved", json={"movie_id": 12}).status_code == 204
    assert client.post("/api/users/3/saved", json={"movie_id": 12}).status_code == 204
    assert movie_ids(client.get("/api/users/3/saved").json()) == [12]


def test_save_unreleased_movie_is_allowed(client):
    assert client.post("/api/users/3/saved", json={"movie_id": 19}).status_code == 204


def test_save_unknown_movie_is_404(client):
    assert client.post("/api/users/3/saved", json={"movie_id": UNKNOWN_MOVIE}).status_code == 404


@pytest.mark.parametrize("body", [{}, {"movie_id": "abc"}])
def test_save_bad_body_is_422(client, body):
    assert client.post("/api/users/3/saved", json=body).status_code == 422


def test_unsave_and_is_saved_flag(client):
    assert client.get("/api/movies/3?user_id=1").json()["is_saved"] is True
    assert client.delete("/api/users/1/saved/3").status_code == 204
    assert client.delete("/api/users/1/saved/3").status_code == 204
    assert client.get("/api/movies/3?user_id=1").json()["is_saved"] is False


# --- browse --------------------------------------------------------------------------------------------------

def test_browse_paging_covers_everything_once(client):
    seen, offset = [], 0
    while offset is not None:
        page = client.get(f"/api/movies?limit=5&offset={offset}").json()
        seen += movie_ids(page["items"])
        offset = page["next_offset"]
    total = len(client.get("/api/movies?limit=50").json()["items"])
    assert len(seen) == len(set(seen)) == total


def test_browse_last_page_has_null_next_offset(client):
    assert client.get("/api/movies?limit=50").json()["next_offset"] is None
    assert client.get("/api/movies?offset=10000").json() == {"items": [], "next_offset": None}


@pytest.mark.parametrize("query", ["limit=0", "limit=51", "offset=-1", "sort=vote_count", "sort=title;DROP",
                                   "min_rating=11", "country=usa", "country=us", "genre_id=abc"])
def test_browse_invalid_params_are_422(client, query):
    assert client.get(f"/api/movies?{query}").status_code == 422


def test_browse_filters(client):
    horror = client.get("/api/movies?genre_id=27&limit=50").json()["items"]
    assert horror and all("Horror" in m["genres"] for m in horror)

    korean = movie_ids(client.get("/api/movies?country=KR").json()["items"])
    assert sorted(korean) == [4, 13]

    good = client.get("/api/movies?min_rating=8.4&limit=50").json()["items"]
    assert good and all(m["vote_average"] >= 8.4 for m in good)

    years = client.get("/api/movies?year_from=2016&year_to=2017&limit=50").json()["items"]
    assert years and all(m["release_date"][:4] in ("2016", "2017") for m in years)


def test_browse_no_matches(client):
    assert client.get("/api/movies?year_from=2020&year_to=2010").json()["items"] == []
    assert client.get("/api/movies?q=zzzzzz").json()["items"] == []


@pytest.mark.parametrize("q", ["' OR 1=1 --", "%", "_", "\\", "'; DROP TABLE movie; --"])
def test_injection_text_is_just_text(client, q):
    for path in ("/api/movies", "/api/movies/search"):
        r = client.get(path, params={"q": q})
        assert r.status_code == 200
        assert (r.json()["items"] if path == "/api/movies" else r.json()) == []


def test_browse_sorts(client):
    def first(sort):
        return client.get(f"/api/movies?sort={sort}&limit=1").json()["items"][0]["movie_id"]
    assert first("popularity") == 9
    assert first("title") == 7  # Amélie
    dates = [m["release_date"] for m in client.get("/api/movies?sort=release_date&limit=50").json()["items"]]
    assert dates[-1] is None  # undated movies go last
    assert dates[:-1] == sorted(dates[:-1], reverse=True)


# --- movie details and shape ---------------------------------------------------------------------------------

MOVIE_FIELDS = {"movie_id", "tmdb_id", "title", "release_date", "runtime_min", "overview", "genres", "countries",
                "poster_path", "backdrop_path", "logo_path", "video_key", "vote_average", "vote_count",
                "imdb_rating", "age_rating", "awards", "avg_rating", "rating_count", "user_stars", "is_saved"}


def test_movie_shape(client):
    m = client.get("/api/movies/13").json()
    assert set(m) == MOVIE_FIELDS
    assert m["countries"] == ["South Korea"] and m["runtime_min"] == 132
    assert m["imdb_rating"] == 8.5 and m["age_rating"] == "R" and m["awards"] == "Won 4 Oscars."
    assert m["tmdb_id"] == m["movie_id"]


def test_movie_without_omdb_or_genres_or_date(client):
    m = client.get("/api/movies/18").json()
    assert m["genres"] == [] and m["release_date"] is None
    assert m["imdb_rating"] is None and m["age_rating"] is None and m["runtime_min"] is None


def test_genre_names_match_frontend(client):
    names = [g["name"] for g in client.get("/api/genres").json()]
    assert "Sci-fi" in names and "Science Fiction" not in names and "TV Movie" not in names
    assert "Sci-fi" in client.get("/api/movies/9").json()["genres"]


def test_user_fields(client):
    anon = client.get("/api/movies/1").json()
    mine = client.get("/api/movies/1?user_id=1").json()
    assert anon["user_stars"] is None and anon["is_saved"] is False
    assert mine["user_stars"] == 5
    assert client.get(f"/api/movies/{UNKNOWN_MOVIE}").status_code == 404


# --- trending, search, upcoming, similar ---------------------------------------------------------------------

def test_trending_released_by_popularity(client):
    movies = client.get("/api/movies/trending").json()
    assert movies[0]["movie_id"] == 9
    assert all(m["release_date"] and m["release_date"] <= TODAY for m in movies)
    pops = [m["movie_id"] for m in movies]
    assert 19 not in pops and 18 not in pops  # unreleased, undated


def test_trending_genre_and_limit(client):
    horror = client.get("/api/movies/trending?genre=horror").json()  # any case
    assert horror and all("Horror" in m["genres"] for m in horror)
    assert len(client.get("/api/movies/trending?limit=3").json()) == 3
    assert client.get("/api/movies/trending?genre=Nope").status_code == 404
    assert client.get("/api/movies/trending?limit=51").status_code == 422


def test_search(client):
    assert movie_ids(client.get("/api/movies/search?q=INTERSTELLAR").json()) == [9]
    assert client.get("/api/movies/search?q=").status_code == 422
    assert client.get("/api/movies/search").status_code == 422


def test_guest_upcoming(client):
    movies = client.get("/api/movies/upcoming").json()
    assert movie_ids(movies) == [19, 20, 21]  # soonest first
    assert all(m["release_date"] > TODAY for m in movies)


def test_guest_upcoming_genres(client):
    assert movie_ids(client.get("/api/movies/upcoming?genres=Horror,Romance").json()) == [19, 21]
    assert movie_ids(client.get("/api/movies/upcoming?genres= sci-fi ").json()) == [20]
    assert client.get("/api/movies/upcoming?genres=Horror,Nope").status_code == 404
    assert len(client.get("/api/movies/upcoming?limit=1").json()) == 1


def test_similar(client):
    similar = client.get("/api/movies/2/similar").json()  # Hereditary: Horror, Mystery, Thriller
    assert similar[0]["movie_id"] == 3  # Get Out shares all three
    assert 2 not in movie_ids(similar) and 19 not in movie_ids(similar)  # not itself, nothing unreleased
    assert len(similar) <= 6
    assert client.get(f"/api/movies/{UNKNOWN_MOVIE}/similar").status_code == 404
    assert client.get("/api/movies/18/similar").json() == []  # no genres, nothing in common


# --- recommendations -----------------------------------------------------------------------------------------

def test_recommendations_exclude_rated_saved_dismissed(client):
    client.post("/api/users/1/recommendations/4/dismiss")
    recs = all_recommended(client.post("/api/users/1/recommendations").json())
    assert not {1, 2, 5, 6, 3, 4} & set(recs)  # rated: 1 2 5 6, saved: 3, dismissed: 4
    assert len(recs) == len(set(recs))  # no duplicates across tastes


def test_recommendations_one_taste_per_favorite_genre(client):
    recs = client.get("/api/users/3/recommendations").json()
    assert sorted(t["label"] for t in recs["tastes"]) == ["Animation", "Comedy", "Fantasy"]


def test_divergent_tastes_stay_separate(client):
    recs = client.get("/api/users/1/recommendations").json()
    assert [t["label"] for t in recs["tastes"]] == ["Horror · Thriller", "Romance"]
    assert recs["tastes"][0]["because"] == ["The Shining", "Hereditary"]


def test_recommendations_skip_unreleased_and_low_votes(client):
    client.put("/api/users/3/preferences", json={"genre_ids": [27, 878, 18]})
    recs = all_recommended(client.post("/api/users/3/recommendations").json())
    assert not {17, 18, 19, 20, 21} & set(recs)


def test_recommendations_respect_min_rating_and_country(client):
    client.put("/api/users/3/preferences", json={"genre_ids": [18], "country_codes": ["JP"], "min_rating": 8.5})
    assert all_recommended(client.post("/api/users/3/recommendations").json()) == [8]


def test_recommendation_filters(client):
    def recs(query):
        return client.get(f"/api/users/1/recommendations?{query}").json()

    assert all("Comedy" in m["genres"] for t in recs("genre=Comedy")["tastes"] for m in t["movies"])
    korean = set(all_recommended(recs("country=KR")))
    assert korean and korean <= {4, 13}
    assert all(m["vote_average"] >= 8.4 for t in recs("min_rating=8.4")["tastes"] for m in t["movies"])
    assert all(m["release_date"][:4] == "2016" for t in recs("year=2016")["tastes"] for m in t["movies"])
    assert client.get("/api/users/1/recommendations?genre=Nope").status_code == 404
    assert client.get("/api/users/1/recommendations?country=kr").status_code == 422


def test_filtered_get_makes_new_run_and_plain_get_reuses_latest(client):
    a = client.get("/api/users/1/recommendations").json()
    b = client.get("/api/users/1/recommendations").json()
    c = client.get("/api/users/1/recommendations?year=2016").json()
    d = client.post("/api/users/1/recommendations").json()
    assert a["run_id"] == b["run_id"] != c["run_id"] != d["run_id"]


def test_dismiss_hides_from_latest_run(client):
    run = client.get("/api/users/1/recommendations").json()
    target = all_recommended(run)[0]
    assert client.post(f"/api/users/1/recommendations/{target}/dismiss").status_code == 204
    assert target not in all_recommended(client.get("/api/users/1/recommendations").json())


def test_dismiss_unknown_movie_is_404(client):
    assert client.post(f"/api/users/1/recommendations/{UNKNOWN_MOVIE}/dismiss").status_code == 404


def test_user_with_no_input_gets_popular(client):
    user_id = client.post("/api/users", json={"username": "cold_start"}).json()["user_id"]
    recs = client.get(f"/api/users/{user_id}/recommendations").json()
    assert [t["label"] for t in recs["tastes"]] == ["Popular"] and recs["tastes"][0]["movies"]


def test_recommendation_scores_present(client):
    movies = client.get("/api/users/1/recommendations").json()["tastes"][0]["movies"]
    assert all(0 <= m["score"] <= 1 for m in movies)


# --- personalized upcoming -----------------------------------------------------------------------------------

def test_upcoming_only_future_and_soonest_first(client):
    client.put("/api/users/3/preferences", json={})  # no filters
    dates = [m["release_date"] for m in client.get("/api/users/3/upcoming").json()]
    assert dates and all(d > TODAY for d in dates)
    assert dates == sorted(dates)


def test_upcoming_matches_tastes_and_respects_limit(client):
    assert movie_ids(client.get("/api/users/1/upcoming").json()) == [19, 21]  # horror, romance
    assert len(client.get("/api/users/1/upcoming?limit=1").json()) == 1
    assert client.get("/api/users/1/upcoming?limit=0").status_code == 422


def test_upcoming_excludes_saved(client):
    client.post("/api/users/1/saved", json={"movie_id": 19})
    assert 19 not in movie_ids(client.get("/api/users/1/upcoming").json())


def test_upcoming_is_not_saved(client):
    from movierec.services import fake_data
    for _ in range(3):
        client.get("/api/users/1/upcoming")
    assert fake_data.runs == []
