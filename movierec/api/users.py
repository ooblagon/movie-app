"""Pseudo login, the user picker, and everything a user owns: preferences, ratings, watchlist."""
from fastapi import APIRouter

from movierec.api.deps import DB, UserId
from movierec.api.models import Login, LoginResult, MovieCard, Preferences, RatedMovie, Rating, RatingIn, User
from movierec.services import prefs, ratings, users, watchlist

router = APIRouter(tags=["users"])


@router.post("/login", response_model=LoginResult)
def login(body: Login, conn: DB):
    return users.login(conn, body.username)


@router.get("/users", response_model=list[User])
def list_users(conn: DB):
    return users.all_users(conn)


@router.get("/users/{user_id}/preferences", response_model=Preferences)
def get_preferences(user_id: UserId, conn: DB):
    return prefs.get(conn, user_id)


@router.put("/users/{user_id}/preferences", response_model=Preferences)
def put_preferences(user_id: UserId, body: Preferences, conn: DB):
    return prefs.replace(conn, user_id, **body.model_dump())


@router.get("/users/{user_id}/ratings", response_model=list[RatedMovie])
def list_ratings(user_id: UserId, conn: DB):
    return ratings.for_user(conn, user_id)


@router.put("/users/{user_id}/ratings/{movie_id}", response_model=Rating)
def put_rating(user_id: UserId, movie_id: int, body: RatingIn, conn: DB):
    return ratings.upsert(conn, user_id, movie_id, body.stars, body.review_text)


@router.delete("/users/{user_id}/ratings/{movie_id}", status_code=204)
def delete_rating(user_id: UserId, movie_id: int, conn: DB):
    ratings.delete(conn, user_id, movie_id)


@router.get("/users/{user_id}/watchlist", response_model=list[MovieCard])
def list_watchlist(user_id: UserId, conn: DB):
    return watchlist.for_user(conn, user_id)


@router.put("/users/{user_id}/watchlist/{movie_id}", status_code=204)
def save_movie(user_id: UserId, movie_id: int, conn: DB):
    watchlist.add(conn, user_id, movie_id)


@router.delete("/users/{user_id}/watchlist/{movie_id}", status_code=204)
def unsave_movie(user_id: UserId, movie_id: int, conn: DB):
    watchlist.remove(conn, user_id, movie_id)
