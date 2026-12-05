"""Genres, countries, browsing and movie details (use cases 1 and 3)."""
from typing import Literal

from fastapi import APIRouter, Query

from movierec.api.deps import DB
from movierec.api.models import Country, Genre, MovieDetail, MoviePage
from movierec.services import catalog, users

router = APIRouter(tags=["catalog"])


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
    limit: int = Query(20, ge=1, le=50),
    offset: int = Query(0, ge=0),
    user_id: int | None = None,
):
    if user_id is not None:
        users.require(conn, user_id)
    return catalog.browse(conn, q, genre_id, country, min_rating, year_from, year_to, sort, limit, offset, user_id)


@router.get("/movies/{movie_id}", response_model=MovieDetail)
def movie_detail(movie_id: int, conn: DB, user_id: int | None = None):
    if user_id is not None:
        users.require(conn, user_id)
    return catalog.movie(conn, movie_id, user_id)
