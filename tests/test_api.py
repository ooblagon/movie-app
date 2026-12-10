"""The API contract (CLAUDE.md), end to end against MySQL: see conftest.py for the test database."""
from datetime import date

import pytest

TODAY = date.today().isoformat()
MOVIE_KEYS = {"movie_id", "tmdb_id", "title", "release_date", "is_released", "runtime_min", "overview", "genres", "countries",
              "providers", "poster_path", "backdrop_path", "logo_path", "video_key", "vote_average", "vote_count", "imdb_rating",
              "age_rating", "awards", "avg_rating", "rating_count", "user_stars", "is_saved", "is_watched"}


def ids(movies):
    return [m["movie_id"] for m in movies]


def recommended(recs):
    return [m["movie_id"] for t in recs["tastes"] for m in t["movies"]]


@pytest.fixture
def released(sql):
    """Released movie ids, most popular first."""
    return [r["movie_id"] for r in sql(
        "SELECT movie_id FROM movie WHERE release_date <= CURDATE() ORDER BY popularity DESC, movie_id")]


@pytest.fixture
def unreleased(sql):
    return [r["movie_id"] for r in sql("SELECT movie_id FROM movie WHERE release_date > CURDATE() ORDER BY movie_id")]


@pytest.fixture
def only_genre(sql):
    """only_genre(name, avoiding) -> released movies with that genre and none of the `avoiding` genres."""
    def pick(name, avoiding=()):
        avoid = ", ".join(["%s"] * len(avoiding)) or "NULL"
        return [r["movie_id"] for r in sql(f"""
            SELECT m.movie_id FROM movie m
            WHERE m.release_date <= CURDATE()
              AND EXISTS (SELECT 1 FROM movie_genre mg JOIN genre g USING (genre_id)
                          WHERE mg.movie_id = m.movie_id AND g.name = %s)
              AND NOT EXISTS (SELECT 1 FROM movie_genre mg JOIN genre g USING (genre_id)
                              WHERE mg.movie_id = m.movie_id AND g.name IN ({avoid}))
            ORDER BY m.vote_count DESC, m.movie_id""", (name, *avoiding))]
    return pick


# --- health, sign up, log in, users --------------------------------------------------------------------------

def test_health(client):
    assert client.get("/api/health").json() == {"api": "ok", "db": True}


PW = "correct horse"


def signup(client, username, password=PW):
    return client.post("/api/users", json={"username": username, "password": password})


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


def test_signup_logs_in_and_login_returns_a_new_token(client):
    r = signup(client, "zz_test_person")
    assert r.status_code == 201
    first = r.json()
    assert set(first) == {"user_id", "username", "token"}
    again = client.post("/api/login", json={"username": "ZZ_TEST_PERSON", "password": PW}).json()  # any case
    assert (again["user_id"], again["username"]) == (first["user_id"], "zz_test_person")
    assert again["token"] != first["token"]
    for token in (first["token"], again["token"]):  # both logins stay valid
        assert client.get("/api/me", headers=bearer(token)).json() == {"user_id": first["user_id"],
                                                                        "username": "zz_test_person"}


def test_taken_username_is_409_in_any_case(client):
    assert signup(client, "zz_test_taken").status_code == 201
    assert signup(client, "zz_test_taken").status_code == 409
    assert signup(client, "ZZ_Test_Taken").status_code == 409


def test_wrong_password_and_unknown_user_get_the_same_401(client):
    signup(client, "zz_test_pw")
    wrong = client.post("/api/login", json={"username": "zz_test_pw", "password": "wrong password"})
    unknown = client.post("/api/login", json={"username": "zz_test_nobody", "password": PW})
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json() == {"detail": "Invalid username or password"}
    assert wrong.headers["www-authenticate"] == "Bearer"


def test_only_a_hash_is_stored(client, sql):
    user = signup(client, "zz_test_hash").json()
    stored = sql("SELECT password_hash FROM users WHERE user_id = %s", (user["user_id"],))[0]["password_hash"]
    assert stored.startswith("$argon2id$") and PW not in stored
    tokens = sql("SELECT token_hash FROM user_session WHERE user_id = %s", (user["user_id"],))
    assert [t["token_hash"] for t in tokens] != [user["token"]] and len(tokens[0]["token_hash"]) == 64


@pytest.mark.parametrize("username", ["ab", "x" * 31, "has space", "semi;colon", "", "émile"])
def test_bad_usernames_are_422(client, username):
    assert signup(client, username).status_code == 422


@pytest.mark.parametrize("body", [{"username": "zz_test_short", "password": "1234567"},
                                  {"username": "zz_test_long", "password": "x" * 129},
                                  {"username": "zz_test_nopw"}])
def test_bad_passwords_are_422(client, body):
    assert client.post("/api/users", json=body).status_code == 422


def test_user_list_is_only_the_demo_accounts(client):
    signup(client, "zz_test_private")
    names = [u["username"] for u in client.get("/api/users", headers={"Authorization": ""}).json()]
    assert names == ["fake_horror_romance", "fake_new_user", "fake_scifi_fan"]


def test_seeded_demo_users_can_log_in(client):
    for name in ("fake_horror_romance", "fake_scifi_fan", "fake_new_user"):
        r = client.post("/api/login", json={"username": name, "password": "demo-password"})
        assert r.status_code == 200 and r.json()["username"] == name


def test_logout_ends_only_that_login(client):
    signup(client, "zz_test_out")
    a, b = (client.post("/api/login", json={"username": "zz_test_out", "password": PW}).json()["token"]
            for _ in range(2))
    assert client.post("/api/logout", headers=bearer(a)).status_code == 204
    assert client.get("/api/me", headers=bearer(a)).status_code == 401
    assert client.get("/api/me", headers=bearer(b)).status_code == 200


def test_expired_login_is_401(client, sql):
    user = signup(client, "zz_test_old").json()
    sql("UPDATE user_session SET expires_at = now() - INTERVAL 1 SECOND WHERE user_id = %s", (user["user_id"],))
    assert client.get("/api/me", headers=bearer(user["token"])).status_code == 401


def test_delete_account_removes_everything(client, new_user, released, sql):
    uid = new_user()
    client.put(f"/api/users/{uid}/ratings/{released[0]}", json={"rating": 5})
    client.post(f"/api/users/{uid}/saved", json={"movie_id": released[1]})
    client.put(f"/api/users/{uid}/preferences", json={"genre_ids": [27], "country_codes": ["US"]})
    client.post(f"/api/users/{uid}/recommendations")
    assert client.delete(f"/api/users/{uid}").status_code == 204
    assert client.get(f"/api/users/{uid}/ratings").status_code == 401  # the login went with the account
    left = sql("""SELECT (SELECT COUNT(*) FROM rating WHERE user_id = %s) + (SELECT COUNT(*) FROM saved WHERE user_id = %s)
                  + (SELECT COUNT(*) FROM user_genre_pref WHERE user_id = %s)
                  + (SELECT COUNT(*) FROM recommendation_run WHERE user_id = %s)
                  + (SELECT COUNT(*) FROM user_session WHERE user_id = %s) AS n""", (uid,) * 5)
    assert left[0]["n"] == 0


USER_PATHS = [("get", "/preferences"), ("put", "/preferences"), ("get", "/ratings"), ("get", "/saved"),
              ("post", "/saved"), ("get", "/recommendations"), ("post", "/recommendations"), ("get", "/upcoming"),
              ("post", "/recommendations/1/dismiss"), ("delete", "/recommendations/1/dismiss"),
              ("delete", "/saved/1"), ("get", "/watched"), ("put", "/watched/1"), ("delete", "/watched/1"),
              ("delete", "")]


def call(client, method, path, **kwargs):
    body = {"put": {"json": {}}, "post": {"json": {"movie_id": 1}}}.get(method, {})
    return client.request(method.upper(), path, **body, **kwargs)


@pytest.mark.parametrize("method, path", USER_PATHS)
def test_user_endpoints_need_a_login(client, new_user, method, path):
    uid = new_user()
    assert call(client, method, f"/api/users/{uid}{path}", headers={"Authorization": ""}).status_code == 401
    assert call(client, method, f"/api/users/{uid}{path}",
                headers={"Authorization": "Bearer not-a-real-token"}).status_code == 401


@pytest.mark.parametrize("method, path", USER_PATHS)
def test_other_users_data_is_403(client, new_user, method, path):
    other = new_user()
    new_user()  # the client is now logged in as someone else
    assert call(client, method, f"/api/users/{other}{path}").status_code == 403


def test_movie_lists_are_open_to_guests_but_reject_a_bad_token(client):
    assert client.get("/api/movies/trending", headers={"Authorization": ""}).status_code == 200
    assert client.get("/api/movies/trending", headers={"Authorization": "Bearer nope"}).status_code == 401


def test_non_integer_user_id_is_422(client, new_user):
    new_user()
    assert client.get("/api/users/abc/saved").status_code == 422


# --- preferences ---------------------------------------------------------------------------------------------

def test_new_user_has_empty_preferences(client, new_user):
    assert client.get(f"/api/users/{new_user()}/preferences").json() == \
        {"genre_ids": [], "country_codes": [], "movie_ids": [], "provider_ids": [], "min_rating": None}


def test_preferences_round_trip_dedupe_and_clear(client, new_user):
    uid = new_user()
    body = {"genre_ids": [878, 27, 27], "country_codes": ["US", "JP"], "min_rating": 6.5}
    want = {"genre_ids": [27, 878], "country_codes": ["JP", "US"], "movie_ids": [], "provider_ids": [],
            "min_rating": 6.5}
    assert client.put(f"/api/users/{uid}/preferences", json=body).json() == want
    assert client.get(f"/api/users/{uid}/preferences").json() == want
    cleared = {"genre_ids": [], "country_codes": [], "movie_ids": [], "provider_ids": [], "min_rating": None}
    assert client.put(f"/api/users/{uid}/preferences", json=cleared).json() == cleared


def test_onboarding_picks_round_trip_and_drive_recommendations(client, new_user, only_genre):
    uid = new_user()
    picks = only_genre("Horror", ["Romance"])[:3]
    body = {"genre_ids": [27], "movie_ids": picks + picks[:1]}
    assert client.put(f"/api/users/{uid}/preferences", json=body).json()["movie_ids"] == sorted(picks)
    tastes = client.post(f"/api/users/{uid}/recommendations").json()["tastes"]
    movies = [m for t in tastes for m in t["movies"]]
    assert not set(picks) & {m["movie_id"] for m in movies}
    # The picks are Horror but may have other genres too (Alien is also Sci-fi), so a pick only has to share
    # a genre with them: a taste claims movies at cosine >= 0.2, which needs a genre in common.
    liked = {g for m in picks for g in client.get(f"/api/movies/{m}").json()["genres"]} | {"Horror"}
    assert movies and all(liked & set(m["genres"]) for m in movies)
    assert any("Horror" in t["label"] for t in tastes)
    assert any(set(t["because"]) for t in tastes)  # the picks are what the row says it's based on


def test_onboarding_pick_must_be_released_and_exist(client, new_user, unreleased):
    uid = new_user()
    r = client.put(f"/api/users/{uid}/preferences", json={"movie_ids": [unreleased[0]]})
    assert r.status_code == 400 and r.json() == {"detail": "Pick movies that are already out"}
    assert client.put(f"/api/users/{uid}/preferences", json={"movie_ids": [0]}).status_code == 404
    assert client.put(f"/api/users/{uid}/preferences", json={"movie_ids": list(range(51))}).status_code == 422


@pytest.mark.parametrize("bad", [{"genre_ids": [999999]}, {"country_codes": ["ZZ"]}, {"movie_ids": [0]},
                                 {"provider_ids": [0]}])
def test_unknown_preference_ids_are_404_and_change_nothing(client, new_user, bad):
    uid = new_user()
    before = {"genre_ids": [27], "country_codes": ["US"], "movie_ids": [], "provider_ids": [], "min_rating": 7.0}
    client.put(f"/api/users/{uid}/preferences", json=before)
    assert client.put(f"/api/users/{uid}/preferences", json=bad).status_code == 404
    assert client.get(f"/api/users/{uid}/preferences").json() == before  # the transaction rolled back


@pytest.mark.parametrize("bad", [{"min_rating": 11}, {"min_rating": -1}, {"genre_ids": ["x"]}])
def test_invalid_preferences_are_422(client, new_user, bad):
    assert client.put(f"/api/users/{new_user()}/preferences", json=bad).status_code == 422


# --- ratings -------------------------------------------------------------------------------------------------

def test_rating_put_twice_leaves_one_row(client, new_user, released, sql):
    uid, movie = new_user(), released[0]
    client.put(f"/api/users/{uid}/ratings/{movie}", json={"rating": 3})
    r = client.put(f"/api/users/{uid}/ratings/{movie}", json={"rating": 5, "review": "Better the second time."})
    assert r.status_code == 200
    assert r.json()["rating"] == 5 and r.json()["review"] == "Better the second time."
    assert sql("SELECT COUNT(*) AS n FROM rating WHERE user_id = %s", (uid,))[0]["n"] == 1


@pytest.mark.parametrize("rating", [0, 6, 2.5, "five"])
def test_invalid_rating_is_422(client, new_user, released, rating):
    assert client.put(f"/api/users/{new_user()}/ratings/{released[0]}", json={"rating": rating}).status_code == 422


def test_review_max_500_chars(client, new_user, released):
    uid = new_user()
    assert client.put(f"/api/users/{uid}/ratings/{released[0]}",
                      json={"rating": 4, "review": "x" * 500}).status_code == 200
    assert client.put(f"/api/users/{uid}/ratings/{released[0]}",
                      json={"rating": 4, "review": "x" * 501}).status_code == 422


def test_rating_unknown_movie_is_404(client, new_user):
    assert client.put(f"/api/users/{new_user()}/ratings/0", json={"rating": 4}).status_code == 404


def test_rating_unreleased_movie_is_400(client, new_user, unreleased):
    r = client.put(f"/api/users/{new_user()}/ratings/{unreleased[0]}", json={"rating": 5})
    assert r.status_code == 400
    assert r.json() == {"detail": "Can't rate a movie that isn't out yet"}


def test_rating_delete_is_idempotent(client, new_user, released):
    uid = new_user()
    client.put(f"/api/users/{uid}/ratings/{released[0]}", json={"rating": 4})
    assert client.delete(f"/api/users/{uid}/ratings/{released[0]}").status_code == 204
    assert client.delete(f"/api/users/{uid}/ratings/{released[0]}").status_code == 204
    assert client.get(f"/api/users/{uid}/ratings").json() == []


def test_ratings_newest_first_with_movie_fields(client, new_user, released, sql):
    uid = new_user()
    for movie in released[:3]:
        client.put(f"/api/users/{uid}/ratings/{movie}", json={"rating": 4})
    sql("UPDATE rating SET updated_at = updated_at - INTERVAL 1 DAY WHERE user_id = %s AND movie_id = %s",
        (uid, released[2]))
    rows = client.get(f"/api/users/{uid}/ratings").json()
    assert ids(rows)[-1] == released[2]
    assert MOVIE_KEYS | {"rating", "review", "updated_at"} <= set(rows[0])
    assert rows[0]["user_stars"] == rows[0]["rating"] == 4


def test_community_rating(client, new_user, sql):
    movie = sql("""SELECT m.movie_id FROM movie m WHERE m.release_date <= CURDATE()
                   AND NOT EXISTS (SELECT 1 FROM rating r WHERE r.movie_id = m.movie_id) LIMIT 1""")[0]["movie_id"]
    assert client.get(f"/api/movies/{movie}").json()["avg_rating"] is None
    for stars in (5, 4, 4):
        client.put(f"/api/users/{new_user()}/ratings/{movie}", json={"rating": stars})
    m = client.get(f"/api/movies/{movie}").json()
    assert (m["avg_rating"], m["rating_count"]) == (4.33, 3)


# --- saved ---------------------------------------------------------------------------------------------------

def test_save_twice_is_idempotent(client, new_user, released, sql):
    uid = new_user()
    for _ in range(2):
        assert client.post(f"/api/users/{uid}/saved", json={"movie_id": released[0]}).status_code == 204
    assert sql("SELECT COUNT(*) AS n FROM saved WHERE user_id = %s", (uid,))[0]["n"] == 1


def test_save_unreleased_is_allowed_and_unknown_is_404(client, new_user, unreleased):
    uid = new_user()
    assert client.post(f"/api/users/{uid}/saved", json={"movie_id": unreleased[0]}).status_code == 204
    assert client.post(f"/api/users/{uid}/saved", json={"movie_id": 0}).status_code == 404


@pytest.mark.parametrize("body", [{}, {"movie_id": "x"}])
def test_save_bad_body_is_422(client, new_user, body):
    assert client.post(f"/api/users/{new_user()}/saved", json=body).status_code == 422


def test_saved_list_flag_and_unsave(client, new_user, released):
    uid, movie = new_user(), released[0]
    client.post(f"/api/users/{uid}/saved", json={"movie_id": movie})
    assert ids(client.get(f"/api/users/{uid}/saved").json()) == [movie]
    assert client.get(f"/api/movies/{movie}").json()["is_saved"] is True
    guest = client.get(f"/api/movies/{movie}", headers={"Authorization": ""}).json()
    assert guest["is_saved"] is False and guest["user_stars"] is None
    assert client.delete(f"/api/users/{uid}/saved/{movie}").status_code == 204
    assert client.get(f"/api/users/{uid}/saved").json() == []


# --- browse, search, details ---------------------------------------------------------------------------------

def test_browse_paging_covers_everything_once(client, sql):
    total = sql("SELECT COUNT(*) AS n FROM movie_genre WHERE genre_id = 27")[0]["n"]
    seen, offset = [], 0
    while offset is not None:
        page = client.get("/api/movies", params={"genre_id": 27, "limit": 7, "offset": offset}).json()
        seen += ids(page["items"])
        offset = page["next_offset"]
    assert len(seen) == len(set(seen)) == total


def test_browse_last_page_has_null_next_offset(client, sql):
    total = sql("SELECT COUNT(*) AS n FROM movie")[0]["n"]
    page = client.get("/api/movies", params={"limit": 5, "offset": total - 2}).json()
    assert len(page["items"]) == 2 and page["next_offset"] is None
    assert client.get("/api/movies", params={"offset": total + 10}).json() == {"items": [], "next_offset": None}


@pytest.mark.parametrize("query", [{"limit": 0}, {"limit": 51}, {"offset": -1}, {"sort": "votes"},
                                   {"min_rating": 11}, {"country": "usa"}])
def test_browse_invalid_params_are_422(client, query):
    assert client.get("/api/movies", params=query).status_code == 422


def test_browse_filters(client):
    items = client.get("/api/movies", params={"genre_id": 27, "country": "US", "min_rating": 7, "year_from": 1990,
                                              "year_to": 2010, "limit": 50}).json()["items"]
    assert items
    for m in items:
        assert "Horror" in m["genres"] and "United States" in m["countries"] and m["vote_average"] >= 7
        assert "1990" <= m["release_date"][:4] <= "2010"


@pytest.mark.parametrize("q", ["' OR 1=1 --", "%", "_", "\\", "\"; DROP TABLE movie; --"])
def test_injection_and_wildcards_are_just_text(client, q):
    r = client.get("/api/movies", params={"q": q})
    assert r.status_code == 200
    assert all(q.lower() in m["title"].lower() for m in r.json()["items"])
    assert client.get("/api/genres").status_code == 200  # the tables are still there


@pytest.mark.parametrize("sort, order_by", [
    ("popularity", "popularity DESC, movie_id"), ("rating", "vote_average DESC, movie_id"),
    ("title", "title, movie_id"), ("release_date", "release_date IS NULL, release_date DESC, movie_id"),
])
def test_browse_sorts(client, sql, sort, order_by):
    want = [r["movie_id"] for r in sql(f"SELECT movie_id FROM movie ORDER BY {order_by} LIMIT 50")]
    assert ids(client.get("/api/movies", params={"sort": sort, "limit": 50}).json()["items"]) == want


def test_movie_shape_and_unknown_movie(client, released):
    m = client.get(f"/api/movies/{released[0]}").json()
    assert set(m) == MOVIE_KEYS
    assert m["tmdb_id"] == m["movie_id"] and m["genres"] and m["user_stars"] is None
    assert client.get("/api/movies/0").status_code == 404


def test_genres_and_countries(client, sql):
    genres = client.get("/api/genres").json()
    assert len(genres) == 18 and "Sci-fi" in {g["name"] for g in genres}
    assert client.get("/api/countries").json() == sql("SELECT code, name FROM country ORDER BY name")


def test_user_fields_on_cards(client, new_user, released):
    uid = new_user()
    client.put(f"/api/users/{uid}/ratings/{released[0]}", json={"rating": 2})
    m = client.get(f"/api/movies/{released[0]}").json()
    assert m["user_stars"] == 2
    trending = client.get("/api/movies/trending").json()
    assert {m["movie_id"]: m["user_stars"] for m in trending}.get(released[0]) == 2


def test_trending_released_by_popularity(client, released):
    items = client.get("/api/movies/trending").json()
    assert ids(items) == released[:20]


def test_trending_genre_limit_and_unknown_genre(client):
    items = client.get("/api/movies/trending", params={"genre": "hOrRoR", "limit": 5}).json()
    assert len(items) == 5 and all("Horror" in m["genres"] for m in items)
    assert client.get("/api/movies/trending", params={"genre": "Nope"}).status_code == 404


def test_search(client):
    items = client.get("/api/movies/search", params={"q": "the", "limit": 10}).json()
    assert 0 < len(items) <= 10 and all("the" in m["title"].lower() for m in items)
    assert client.get("/api/movies/search").status_code == 422


def test_guest_upcoming(client):
    items = client.get("/api/movies/upcoming", params={"limit": 50}).json()
    dates = [m["release_date"] for m in items]
    assert items and all(d > TODAY for d in dates) and dates == sorted(dates)
    assert not any(m["is_released"] for m in items)
    assert all(m["is_released"] for m in client.get("/api/movies/trending").json())
    horror = client.get("/api/movies/upcoming", params={"genres": "Horror, sci-fi"}).json()
    assert all({"Horror", "Sci-fi"} & set(m["genres"]) for m in horror)
    assert client.get("/api/movies/upcoming", params={"genres": "Horror,Nope"}).status_code == 404


def test_similar(client, released, sql):
    movie = released[0]
    mine = {r["genre_id"] for r in sql("SELECT genre_id FROM movie_genre WHERE movie_id = %s", (movie,))}
    items = client.get(f"/api/movies/{movie}/similar").json()
    assert len(items) == 6 and movie not in ids(items)
    for m in items:
        theirs = {r["genre_id"] for r in sql("SELECT genre_id FROM movie_genre WHERE movie_id = %s", (m["movie_id"],))}
        assert mine & theirs and m["release_date"] <= TODAY
    assert client.get("/api/movies/0/similar").status_code == 404


# --- recommendations and upcoming ------------------------------------------------------------------------------

def test_recommendations_exclude_rated_saved_dismissed(client, new_user, only_genre):
    uid = new_user()
    horror = only_genre("Horror")
    for movie in horror[:6]:
        client.put(f"/api/users/{uid}/ratings/{movie}", json={"rating": 5})
    client.post(f"/api/users/{uid}/saved", json={"movie_id": horror[6]})
    first = recommended(client.post(f"/api/users/{uid}/recommendations").json())
    client.post(f"/api/users/{uid}/recommendations/{first[0]}/dismiss")
    again = recommended(client.post(f"/api/users/{uid}/recommendations").json())
    assert again and len(again) == len(set(again))
    assert not set(again) & (set(horror[:7]) | {first[0]})


def test_divergent_tastes_stay_separate(client, new_user, only_genre):
    uid = new_user()
    for movie in only_genre("Horror", ["Romance"])[:8] + only_genre("Romance", ["Horror"])[:8]:
        client.put(f"/api/users/{uid}/ratings/{movie}", json={"rating": 5})
    tastes = client.post(f"/api/users/{uid}/recommendations").json()["tastes"]
    assert len(tastes) == 2
    assert len(tastes[0]["movies"]) == len(tastes[1]["movies"]) == 50
    assert all(t["because"] and t["label"] for t in tastes)


def test_favorite_genres_give_one_taste_each(client, new_user):
    uid = new_user()
    client.put(f"/api/users/{uid}/preferences", json={"genre_ids": [16, 35, 14]})
    tastes = client.post(f"/api/users/{uid}/recommendations").json()["tastes"]
    assert len(tastes) == 3 and sum(len(t["movies"]) for t in tastes) == 100


def test_user_with_no_input_gets_popular(client, new_user):
    tastes = client.post(f"/api/users/{new_user()}/recommendations").json()["tastes"]
    assert [t["label"] for t in tastes] == ["Popular"] and len(tastes[0]["movies"]) == 100


def test_recommendations_skip_unreleased_and_respect_preferences(client, new_user):
    uid = new_user()
    client.put(f"/api/users/{uid}/preferences", json={"genre_ids": [28], "country_codes": ["US"], "min_rating": 7})
    movies = [m for t in client.post(f"/api/users/{uid}/recommendations").json()["tastes"] for m in t["movies"]]
    assert movies
    for m in movies:
        assert m["release_date"] <= TODAY and m["vote_average"] >= 7 and "United States" in m["countries"]
        assert isinstance(m["score"], float)


def test_recommendation_filters(client, new_user, sql):
    year = sql("""SELECT YEAR(m.release_date) AS y FROM movie m JOIN movie_genre mg USING (movie_id)
                  WHERE mg.genre_id = 18 AND m.release_date <= CURDATE()
                  GROUP BY y ORDER BY COUNT(*) DESC, y LIMIT 1""")[0]["y"]
    uid = new_user()
    client.put(f"/api/users/{uid}/preferences", json={"genre_ids": [28, 18]})
    movies = [m for t in client.post(f"/api/users/{uid}/recommendations",
                                     params={"genre": "drama", "year": year}).json()["tastes"] for m in t["movies"]]
    assert movies and all("Drama" in m["genres"] and m["release_date"].startswith(str(year)) for m in movies)
    assert client.post(f"/api/users/{uid}/recommendations", params={"genre": "Nope"}).status_code == 404


def test_get_reuses_latest_run_and_filters_make_a_new_one(client, new_user, sql):
    uid = new_user()
    first = client.get(f"/api/users/{uid}/recommendations").json()
    assert client.get(f"/api/users/{uid}/recommendations").json()["run_id"] == first["run_id"]
    filtered = client.get(f"/api/users/{uid}/recommendations", params={"year": 2015}).json()
    assert filtered["run_id"] != first["run_id"]
    assert client.get(f"/api/users/{uid}/recommendations").json()["run_id"] == filtered["run_id"]
    rows = sql("SELECT COUNT(*) AS n FROM recommendation WHERE run_id = %s", (first["run_id"],))[0]["n"]
    assert rows == len(recommended(first))


TASTE_CHANGES = {
    "rate": lambda c, uid, m: c.put(f"/api/users/{uid}/ratings/{m[2]}", json={"rating": 4}),
    "re-rate": lambda c, uid, m: c.put(f"/api/users/{uid}/ratings/{m[0]}", json={"rating": 1}),
    "unrate": lambda c, uid, m: c.delete(f"/api/users/{uid}/ratings/{m[0]}"),
    "save": lambda c, uid, m: c.post(f"/api/users/{uid}/saved", json={"movie_id": m[2]}),
    "unsave": lambda c, uid, m: c.delete(f"/api/users/{uid}/saved/{m[1]}"),
    "genres": lambda c, uid, m: c.put(f"/api/users/{uid}/preferences", json={"genre_ids": [35]}),
    "min_rating": lambda c, uid, m: c.put(f"/api/users/{uid}/preferences", json={"min_rating": 7}),
    "pick": lambda c, uid, m: c.put(f"/api/users/{uid}/preferences", json={"movie_ids": [m[2]]}),
}


@pytest.mark.parametrize("change", TASTE_CHANGES)
def test_get_makes_a_fresh_run_after_a_taste_change(client, new_user, released, change):
    uid = new_user()
    client.put(f"/api/users/{uid}/ratings/{released[0]}", json={"rating": 5})
    client.post(f"/api/users/{uid}/saved", json={"movie_id": released[1]})
    before = client.get(f"/api/users/{uid}/recommendations").json()["run_id"]
    assert client.get(f"/api/users/{uid}/recommendations").json()["run_id"] == before
    assert TASTE_CHANGES[change](client, uid, released).status_code < 300
    after = client.get(f"/api/users/{uid}/recommendations").json()["run_id"]
    assert after != before
    assert client.get(f"/api/users/{uid}/recommendations").json()["run_id"] == after  # and then it's reused


def test_dismissing_or_a_rejected_write_keeps_the_run(client, new_user, unreleased):
    uid = new_user()
    run = client.get(f"/api/users/{uid}/recommendations").json()
    client.post(f"/api/users/{uid}/recommendations/{recommended(run)[0]}/dismiss")
    assert client.put(f"/api/users/{uid}/ratings/{unreleased[0]}", json={"rating": 5}).status_code == 400
    assert client.get(f"/api/users/{uid}/recommendations").json()["run_id"] == run["run_id"]


def test_dismiss_hides_from_latest_run(client, new_user):
    uid = new_user()
    run = client.get(f"/api/users/{uid}/recommendations").json()
    movie = recommended(run)[0]
    assert client.post(f"/api/users/{uid}/recommendations/{movie}/dismiss").status_code == 204
    after = client.get(f"/api/users/{uid}/recommendations").json()
    assert after["run_id"] == run["run_id"] and movie not in recommended(after)
    assert client.post(f"/api/users/{uid}/recommendations/0/dismiss").status_code == 404


def test_upcoming_only_future_soonest_first_and_not_saved(client, new_user, sql):
    uid = new_user()
    client.put(f"/api/users/{uid}/preferences", json={"genre_ids": [28, 878]})
    items = client.get(f"/api/users/{uid}/upcoming", params={"limit": 10}).json()
    dates = [m["release_date"] for m in items]
    assert 0 < len(items) <= 10 and all(d > TODAY for d in dates) and dates == sorted(dates)
    assert sql("SELECT COUNT(*) AS n FROM recommendation_run WHERE user_id = %s", (uid,))[0]["n"] == 0


def test_upcoming_excludes_saved(client, new_user):
    uid = new_user()
    client.put(f"/api/users/{uid}/preferences", json={"genre_ids": [28]})
    first = client.get(f"/api/users/{uid}/upcoming").json()[0]["movie_id"]
    client.post(f"/api/users/{uid}/saved", json={"movie_id": first})
    assert first not in ids(client.get(f"/api/users/{uid}/upcoming").json())


# --- watched -------------------------------------------------------------------------------------------------

def test_watched_round_trip_and_flag(client, new_user, released):
    uid, movie = new_user(), released[0]
    for _ in range(2):  # idempotent
        assert client.put(f"/api/users/{uid}/watched/{movie}").status_code == 204
    assert ids(client.get(f"/api/users/{uid}/watched").json()) == [movie]
    assert client.get(f"/api/movies/{movie}").json()["is_watched"] is True
    assert client.delete(f"/api/users/{uid}/watched/{movie}").status_code == 204
    assert client.get(f"/api/users/{uid}/watched").json() == []


def test_watched_must_be_released_and_exist(client, new_user, unreleased):
    uid = new_user()
    r = client.put(f"/api/users/{uid}/watched/{unreleased[0]}")
    assert r.status_code == 400 and r.json() == {"detail": "Can't mark a movie watched before it's out"}
    assert client.put(f"/api/users/{uid}/watched/0").status_code == 404


def test_watching_takes_a_movie_off_the_watchlist(client, new_user, released):
    uid, movie = new_user(), released[0]
    client.post(f"/api/users/{uid}/saved", json={"movie_id": movie})
    client.put(f"/api/users/{uid}/watched/{movie}")
    assert client.get(f"/api/users/{uid}/saved").json() == []


def test_rating_marks_watched_and_leaves_the_watchlist(client, new_user, released):
    uid, movie = new_user(), released[0]
    client.post(f"/api/users/{uid}/saved", json={"movie_id": movie})
    client.put(f"/api/users/{uid}/ratings/{movie}", json={"rating": 4})
    rows = client.get(f"/api/users/{uid}/watched").json()
    assert ids(rows) == [movie] and rows[0]["user_stars"] == 4
    assert client.get(f"/api/users/{uid}/saved").json() == []


def test_removing_a_rating_keeps_it_watched_but_unwatching_removes_the_rating(client, new_user, released):
    uid, a, b = new_user(), released[0], released[1]
    for movie in (a, b):
        client.put(f"/api/users/{uid}/ratings/{movie}", json={"rating": 5, "review": "Great."})
    client.delete(f"/api/users/{uid}/ratings/{a}")
    assert set(ids(client.get(f"/api/users/{uid}/watched").json())) == {a, b}
    client.delete(f"/api/users/{uid}/watched/{b}")
    assert client.get(f"/api/users/{uid}/ratings").json() == []
    assert ids(client.get(f"/api/users/{uid}/watched").json()) == [a]


def test_onboarding_picks_count_as_watched(client, new_user, released):
    uid = new_user()
    client.put(f"/api/users/{uid}/preferences", json={"movie_ids": released[:2]})
    assert set(ids(client.get(f"/api/users/{uid}/watched").json())) == set(released[:2])


def test_watched_movies_are_never_recommended(client, new_user, only_genre):
    uid = new_user()
    horror = only_genre("Horror")
    client.put(f"/api/users/{uid}/preferences", json={"genre_ids": [27]})
    first = recommended(client.get(f"/api/users/{uid}/recommendations").json())
    client.put(f"/api/users/{uid}/watched/{first[0]}")
    assert first[0] not in recommended(client.get(f"/api/users/{uid}/recommendations").json())
    assert horror  # sanity: the catalog has horror movies


def test_undismiss_brings_a_movie_back_in_the_same_run(client, new_user):
    uid = new_user()
    run = client.get(f"/api/users/{uid}/recommendations").json()
    movie = recommended(run)[0]
    client.post(f"/api/users/{uid}/recommendations/{movie}/dismiss")
    assert client.delete(f"/api/users/{uid}/recommendations/{movie}/dismiss").status_code == 204
    again = client.get(f"/api/users/{uid}/recommendations").json()
    assert again["run_id"] == run["run_id"] and recommended(again)[0] == movie
    assert client.delete(f"/api/users/{uid}/recommendations/0/dismiss").status_code == 404


# --- streaming services --------------------------------------------------------------------------------------

STREAM_A, STREAM_B = 990001, 990002  # far from TMDb's provider ids, so they never clash with loaded data


@pytest.fixture
def streaming(sql):
    """Two made-up services: A streams the 60 most popular recommendable released movies, B the next 30 (US).
    Deleted afterwards, which also clears them from users' preferences (cascade). Returns {provider_id: ids}."""
    movies = [r["movie_id"] for r in sql("""
        SELECT movie_id FROM movie WHERE release_date <= CURDATE() AND vote_count >= 20 AND adult = 0
        ORDER BY popularity DESC, movie_id LIMIT 90""")]
    on = {STREAM_A: movies[:60], STREAM_B: movies[60:]}
    sql("DELETE FROM provider WHERE provider_id IN (%s, %s)", (STREAM_A, STREAM_B))
    sql("INSERT INTO provider (provider_id, name, logo_path) VALUES (%s, 'zz Stream A', '/a.png'),"
        " (%s, 'zz Stream B', NULL)", (STREAM_A, STREAM_B))
    for provider_id, movie_ids in on.items():
        with_region = ", ".join(["(%s, %s, 'US')"] * len(movie_ids))
        sql(f"INSERT INTO movie_provider (movie_id, provider_id, region) VALUES {with_region}",
            [v for m in movie_ids for v in (m, provider_id)])
    sql("INSERT INTO movie_provider (movie_id, provider_id, region) VALUES (%s, %s, 'GB')", (movies[-1], STREAM_A))
    yield on
    sql("DELETE FROM provider WHERE provider_id IN (%s, %s)", (STREAM_A, STREAM_B))


def test_provider_list_counts_us_movies_most_first(client, streaming):
    listed = {p["provider_id"]: p for p in client.get("/api/providers").json()}
    assert listed[STREAM_A] == {"provider_id": STREAM_A, "name": "zz Stream A", "logo_path": "/a.png",
                                "movie_count": 60}  # the GB row doesn't count
    assert listed[STREAM_B]["movie_count"] == 30
    counts = [p["movie_count"] for p in client.get("/api/providers").json()]
    assert counts == sorted(counts, reverse=True)


def test_services_round_trip_in_preferences(client, new_user, streaming):
    uid = new_user()
    r = client.put(f"/api/users/{uid}/preferences", json={"provider_ids": [STREAM_B, STREAM_A, STREAM_B]})
    assert r.json()["provider_ids"] == [STREAM_A, STREAM_B]
    assert client.get(f"/api/users/{uid}/preferences").json()["provider_ids"] == [STREAM_A, STREAM_B]


def test_movies_list_their_services(client, streaming):
    both = set(streaming[STREAM_A]) & set(streaming[STREAM_B])
    assert not both
    assert "zz Stream A" in client.get(f"/api/movies/{streaming[STREAM_A][0]}").json()["providers"]
    # Real services may be listed too (the snapshot has US provider data); only the test ones are known here.
    b = client.get(f"/api/movies/{streaming[STREAM_B][0]}").json()["providers"]
    assert "zz Stream B" in b and "zz Stream A" not in b


def test_recommendations_stick_to_my_services_unless_any_service(client, new_user, streaming):
    uid = new_user()
    client.put(f"/api/users/{uid}/preferences", json={"genre_ids": [18, 28, 35], "provider_ids": [STREAM_B]})
    run = client.post(f"/api/users/{uid}/recommendations").json()
    assert run["on_my_services"] is True
    assert recommended(run) and set(recommended(run)) <= set(streaming[STREAM_B])
    assert all("zz Stream B" in m["providers"] for t in run["tastes"] for m in t["movies"])
    assert client.get(f"/api/users/{uid}/recommendations").json()["run_id"] == run["run_id"]

    wide = client.get(f"/api/users/{uid}/recommendations", params={"any_service": True}).json()
    assert wide["on_my_services"] is False and wide["run_id"] != run["run_id"]
    assert set(recommended(wide)) - set(streaming[STREAM_B])


def test_no_services_means_no_streaming_filter(client, new_user, streaming):
    uid = new_user()
    client.put(f"/api/users/{uid}/preferences", json={"genre_ids": [18, 28, 35]})
    run = client.post(f"/api/users/{uid}/recommendations").json()
    assert run["on_my_services"] is False
    assert set(recommended(run)) - set(streaming[STREAM_A]) - set(streaming[STREAM_B])


def test_changing_services_makes_a_fresh_run(client, new_user, streaming):
    uid = new_user()
    client.put(f"/api/users/{uid}/preferences", json={"genre_ids": [18]})
    before = client.get(f"/api/users/{uid}/recommendations").json()["run_id"]
    client.put(f"/api/users/{uid}/preferences", json={"genre_ids": [18], "provider_ids": [STREAM_A]})
    after = client.get(f"/api/users/{uid}/recommendations").json()
    assert after["run_id"] != before and after["on_my_services"] is True


def test_upcoming_ignores_services(client, new_user, streaming):
    uid = new_user()
    client.put(f"/api/users/{uid}/preferences", json={"genre_ids": [18, 28, 35], "provider_ids": [STREAM_A]})
    upcoming = client.get(f"/api/users/{uid}/upcoming").json()
    assert upcoming and all(m["release_date"] > TODAY for m in upcoming)


def test_browse_by_service_and_my_services(client, new_user, streaming):
    page = client.get("/api/movies", params={"provider_id": STREAM_B, "limit": 50}).json()
    assert sorted(ids(page["items"])) == sorted(streaming[STREAM_B]) and page["next_offset"] is None
    assert client.get("/api/movies", params={"on_my_services": True},
                      headers={"Authorization": ""}).status_code == 401
    uid = new_user()
    assert client.get("/api/movies", params={"on_my_services": True}).json()["items"] == []  # no services yet
    client.put(f"/api/users/{uid}/preferences", json={"provider_ids": [STREAM_A, STREAM_B]})
    seen, offset = [], 0
    while offset is not None:
        page = client.get("/api/movies", params={"on_my_services": True, "limit": 50, "offset": offset}).json()
        seen += ids(page["items"])
        offset = page["next_offset"]
    assert sorted(seen) == sorted(streaming[STREAM_A] + streaming[STREAM_B])
