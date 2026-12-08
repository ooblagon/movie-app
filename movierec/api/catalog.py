"""Genres, countries and movies: browse, search, trending, upcoming, similar, details (use cases 1, 3, 4).
Open to guests. With a login token, movies come with that user's user_stars and is_saved."""
from typing import Literal

from fastapi import APIRouter, Query

from movierec.api.deps import DB, MaybeMe
from movierec.api.models import Country, Genre, Movie, MoviePage, Provider
from movierec.services import Unauthorized, catalog, providers

router = APIRouter(tags=["catalog"])

Limit = Query(20, ge=1, le=50)


def uid(me):
    return me["user_id"] if me else None


@router.get("/genres", response_model=list[Genre])
def list_genres(conn: DB):
    return catalog.genres(conn)


@router.get("/countries", response_model=list[Country])
def list_countries(conn: DB):
    return catalog.countries(conn)


@router.get("/providers", response_model=list[Provider])
def list_providers(conn: DB):
    """Streaming services that carry at least one movie (US, subscription),
    Save the user's picks as Preferences.provider_ids."""
    return providers.all_providers(conn)


@router.get("/movies", response_model=MoviePage)
def browse_movies(
    conn: DB,
    me: MaybeMe,
    q: str | None = Query(None, max_length=100),
    genre_id: int | None = None,
    country: str | None = Query(None, pattern="^[A-Z]{2}$"),
    min_rating: float | None = Query(None, ge=0, le=10),
    year_from: int | None = None,
    year_to: int | None = None,
    provider_id: int | None = None,
    on_my_services: bool = Query(False, description="Only movies on the logged-in user's streaming services"),
    sort: Literal["popularity", "rating", "release_date", "title"] = "popularity",
    limit: int = Limit,
    offset: int = Query(0, ge=0),
):
    if on_my_services and me is None:
        raise Unauthorized("Log in to filter by your streaming services")
    return catalog.browse(conn, q, genre_id, country, min_rating, year_from, year_to, sort, limit, offset, uid(me),
                          provider_id, on_my_services)


# These three come before /movies/{movie_id} so "trending" isn't read as a movie id.
@router.get("/movies/trending", response_model=list[Movie])
def trending(conn: DB, me: MaybeMe, genre: str | None = None, limit: int = Limit):
    genre_id = catalog.genre_ids(conn, [genre])[0] if genre else None
    return catalog.trending(conn, genre_id, limit, uid(me))


@router.get("/movies/upcoming", response_model=list[Movie])
def upcoming(conn: DB, me: MaybeMe, genres: str | None = Query(None, description="Comma-separated genre names"),
             limit: int = Limit):
    names = [g.strip() for g in genres.split(",") if g.strip()] if genres else []
    return catalog.upcoming(conn, catalog.genre_ids(conn, names), limit, uid(me))


@router.get("/movies/search", response_model=list[Movie])
def search(conn: DB, me: MaybeMe, q: str = Query(min_length=1, max_length=100), limit: int = Limit):
    return catalog.search(conn, q, limit, uid(me))


@router.get("/movies/{movie_id}", response_model=Movie)
def movie_detail(movie_id: int, conn: DB, me: MaybeMe):
    return catalog.movie(conn, movie_id, uid(me))


@router.get("/movies/{movie_id}/similar", response_model=list[Movie])
def similar(movie_id: int, conn: DB, me: MaybeMe, limit: int = Query(6, ge=1, le=50)):
    return catalog.similar(conn, movie_id, limit, uid(me))
