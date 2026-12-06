"""Genres, countries and movies: browse, search, trending, upcoming, similar, details (use cases 1, 3, 4).
Every movie endpoint takes an optional user_id that fills in user_stars and is_saved."""
from typing import Literal

from fastapi import APIRouter, Query

from movierec.api.deps import DB
from movierec.api.models import Country, Genre, Movie, MoviePage
from movierec.services import catalog, users

router = APIRouter(tags=["catalog"])

Limit = Query(20, ge=1, le=50)


def check_user(conn, user_id):
    if user_id is not None:
        users.require(conn, user_id)


@router.get("/genres", response_model=list[Genre])
def list_genres(conn: DB):
    return catalog.genres(conn)


@router.get("/countries", response_model=list[Country])
def list_countries(conn: DB):
    return catalog.countries(conn)


@router.get("/movies", response_model=MoviePage)
def browse_movies(
    conn: DB,
    q: str | None = Query(None, max_length=100),
    genre_id: int | None = None,
    country: str | None = Query(None, pattern="^[A-Z]{2}$"),
    min_rating: float | None = Query(None, ge=0, le=10),
    year_from: int | None = None,
    year_to: int | None = None,
    sort: Literal["popularity", "rating", "release_date", "title"] = "popularity",
    limit: int = Limit,
    offset: int = Query(0, ge=0),
    user_id: int | None = None,
):
    check_user(conn, user_id)
    return catalog.browse(conn, q, genre_id, country, min_rating, year_from, year_to, sort, limit, offset, user_id)


# These three come before /movies/{movie_id} so "trending" isn't read as a movie id.
@router.get("/movies/trending", response_model=list[Movie])
def trending(conn: DB, genre: str | None = None, limit: int = Limit, user_id: int | None = None):
    check_user(conn, user_id)
    genre_id = catalog.genre_ids(conn, [genre])[0] if genre else None
    return catalog.trending(conn, genre_id, limit, user_id)


@router.get("/movies/upcoming", response_model=list[Movie])
def upcoming(conn: DB, genres: str | None = Query(None, description="Comma-separated genre names"),
             limit: int = Limit, user_id: int | None = None):
    check_user(conn, user_id)
    names = [g.strip() for g in genres.split(",") if g.strip()] if genres else []
    return catalog.upcoming(conn, catalog.genre_ids(conn, names), limit, user_id)


@router.get("/movies/search", response_model=list[Movie])
def search(conn: DB, q: str = Query(min_length=1, max_length=100), limit: int = Limit, user_id: int | None = None):
    check_user(conn, user_id)
    return catalog.search(conn, q, limit, user_id)


@router.get("/movies/{movie_id}", response_model=Movie)
def movie_detail(movie_id: int, conn: DB, user_id: int | None = None):
    check_user(conn, user_id)
    return catalog.movie(conn, movie_id, user_id)


@router.get("/movies/{movie_id}/similar", response_model=list[Movie])
def similar(movie_id: int, conn: DB, limit: int = Query(6, ge=1, le=50), user_id: int | None = None):
    check_user(conn, user_id)
    return catalog.similar(conn, movie_id, limit, user_id)
