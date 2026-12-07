"""In-memory stand-in for the database, used by the stub services. Delete it once every service runs real SQL."""
from datetime import date, datetime, timedelta

from movierec.services import NotFound

# TMDb's movie genres as the frontend names them: "Science Fiction" shortened to "Sci-fi", "TV Movie" left out.
GENRES = {
    28: "Action", 12: "Adventure", 16: "Animation", 35: "Comedy", 80: "Crime", 99: "Documentary", 18: "Drama",
    10751: "Family", 14: "Fantasy", 36: "History", 27: "Horror", 10402: "Music", 9648: "Mystery",
    10749: "Romance", 878: "Sci-fi", 53: "Thriller", 10752: "War", 37: "Western",
}

COUNTRIES = {
    "US": "United States of America", "GB": "United Kingdom", "FR": "France",
    "JP": "Japan", "KR": "South Korea", "IN": "India",
}

_today = date.today()


def _movie(movie_id, title, release, rating, votes, popularity, genre_ids, country_codes, runtime=None,
           imdb=None, age=None, awards=None):
    if isinstance(release, str):
        release = date.fromisoformat(release)
    return {
        "movie_id": movie_id, "tmdb_id": movie_id, "title": title, "overview": f"Sample overview for {title}.",
        "release_date": release, "runtime_min": runtime, "popularity": popularity,
        "vote_average": rating, "vote_count": votes, "adult": False,
        "poster_path": None, "backdrop_path": None, "logo_path": None, "video_key": None,
        "imdb_rating": imdb, "age_rating": age, "awards": awards,  # from OMDb, only for enriched movies
        "genre_ids": genre_ids, "country_codes": country_codes,
    }


MOVIES = {m["movie_id"]: m for m in [
    _movie(1, "The Shining", "1980-05-23", 8.2, 17000, 60.0, [27, 53], ["US", "GB"], 146, 8.4, "R"),
    _movie(2, "Hereditary", "2018-06-07", 7.3, 8000, 45.0, [27, 9648, 53], ["US"], 127),
    _movie(3, "Get Out", "2017-02-24", 7.6, 17000, 50.0, [27, 9648, 53], ["US"], 104, 7.8, "R", "Won 1 Oscar."),
    _movie(4, "Train to Busan", "2016-07-20", 7.8, 8000, 40.0, [27, 28, 53], ["KR"], 118),
    _movie(5, "The Notebook", "2004-06-25", 7.9, 11000, 70.0, [10749, 18], ["US"], 123, 7.8, "PG-13"),
    _movie(6, "Pride & Prejudice", "2005-09-16", 7.9, 7500, 55.0, [10749, 18], ["GB", "US"], 129, 7.8, "PG"),
    _movie(7, "Amélie", "2001-04-25", 7.9, 11000, 35.0, [35, 10749], ["FR"], 122, 8.3, "R"),
    _movie(8, "Your Name.", "2016-08-26", 8.5, 11000, 65.0, [16, 10749, 18], ["JP"], 106, 8.4, "PG"),
    _movie(9, "Interstellar", "2014-11-05", 8.4, 35000, 140.0, [12, 18, 878], ["US", "GB"], 169, 8.7, "PG-13",
           "Won 1 Oscar."),
    _movie(10, "Blade Runner 2049", "2017-10-04", 7.6, 13000, 60.0, [878, 18], ["US"], 164, 8.0, "R"),
    _movie(11, "Arrival", "2016-11-10", 7.6, 17000, 45.0, [878, 18, 9648], ["US"], 116, 7.9, "PG-13"),
    _movie(12, "Spirited Away", "2001-07-20", 8.5, 16000, 90.0, [16, 10751, 14], ["JP"], 125, 8.6, "PG",
           "Won 1 Oscar."),
    _movie(13, "Parasite", "2019-05-30", 8.5, 18000, 85.0, [35, 53, 18], ["KR"], 132, 8.5, "R", "Won 4 Oscars."),
    _movie(14, "Mad Max: Fury Road", "2015-05-13", 7.6, 22000, 75.0, [28, 12, 878], ["US"], 120, 8.1, "R"),
    _movie(15, "RRR", "2022-03-24", 7.8, 1500, 40.0, [28, 18], ["IN"], 187),
    _movie(16, "The Grand Budapest Hotel", "2014-02-26", 8.0, 15000, 50.0, [35, 18], ["US", "GB"], 99, 8.1, "R"),
    # edge cases
    _movie(17, "Tiny Indie (3 votes)", "2020-01-01", 9.5, 3, 0.5, [18], ["US"]),
    _movie(18, "No Genres, No Date", None, 6.0, 500, 5.0, [], []),
    _movie(19, "Upcoming Horror", _today + timedelta(days=10), 0.0, 0, 30.0, [27], ["US"]),
    _movie(20, "Upcoming Space Sequel", _today + timedelta(days=45), 0.0, 0, 30.0, [878, 28], ["US"]),
    _movie(21, "Upcoming Romance", _today + timedelta(days=120), 0.0, 0, 20.0, [10749, 35], ["GB"]),
]}


def reset():
    """(Re)create the mutable tables: users, ratings, saved movies, preferences, recommendation runs."""
    global users, ratings, saved, prefs, runs, dismissed
    now = datetime.now().replace(microsecond=0)

    def rated(stars, days_ago, review=None):
        return {"rating": stars, "review": review, "updated_at": now - timedelta(days=days_ago)}

    users = {
        1: {"user_id": 1, "username": "fake_horror_romance"},
        2: {"user_id": 2, "username": "fake_scifi_fan"},
        3: {"user_id": 3, "username": "fake_new_user"},
    }
    ratings = {  # (user_id, movie_id) -> rating
        (1, 1): rated(5, 30, "Terrifying in the best way."), (1, 2): rated(5, 20),
        (1, 5): rated(5, 10, "Cried twice."), (1, 6): rated(4, 5),
        (2, 9): rated(5, 40, "A masterpiece."), (2, 11): rated(4, 15), (2, 5): rated(2, 3, "Not for me."),
    }
    saved = {(1, 3): now - timedelta(days=2), (2, 10): now - timedelta(days=1)}  # (user_id, movie_id) -> saved_at
    prefs = {
        1: {"genre_ids": [27, 10749], "country_codes": [], "min_rating": None},
        2: {"genre_ids": [878], "country_codes": ["US"], "min_rating": 7.0},
        3: {"genre_ids": [16, 35, 14], "country_codes": [], "min_rating": None},
    }
    runs = []  # {"run_id", "user_id", "created_at", "params", "tastes": [{..., "movies": [(movie_id, score)]}]}
    dismissed = set()  # (user_id, movie_id)


def catalog_rows():
    """The four row lists engine.build_catalog takes, shaped like the SQL in engine.catalog.load_from_db returns."""
    movies = list(MOVIES.values())
    return (movies,
            [{"movie_id": m["movie_id"], "genre_id": g} for m in movies for g in m["genre_ids"]],
            [{"movie_id": m["movie_id"], "code": c} for m in movies for c in m["country_codes"]],
            [{"genre_id": g, "name": n} for g, n in GENRES.items()])


def check_movie(movie_id):
    if movie_id not in MOVIES:
        raise NotFound("Unknown movie")


def card(movie_id, user_id=None):
    """A movie in the API's Movie shape, with the community rating and (given a user) their stars and saved flag."""
    m = MOVIES[movie_id]
    stars = [r["rating"] for (_, mid), r in ratings.items() if mid == movie_id]
    mine = ratings.get((user_id, movie_id))
    return {
        **m,
        "genres": [GENRES[g] for g in m["genre_ids"]],
        "countries": [COUNTRIES[c] for c in m["country_codes"]],
        "avg_rating": round(sum(stars) / len(stars), 2) if stars else None,
        "rating_count": len(stars),
        "is_saved": (user_id, movie_id) in saved,
        "user_stars": mine["rating"] if mine else None,
    }


reset()
