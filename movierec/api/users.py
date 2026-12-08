"""Accounts (sign up, log in, log out, delete) and everything a user owns: preferences, ratings, saved and
watched movies. Every /users/{user_id}/... endpoint needs that user's login token."""
from fastapi import APIRouter

from movierec.api.deps import DB, Me, Token, UserId
from movierec.api.models import Login, Movie, Preferences, RatedMovie, Rating, RatingIn, SaveIn, Session, SignUp, User
from movierec.services import prefs, ratings, saved, users, watched

router = APIRouter(tags=["users"])


@router.post("/users", response_model=Session, status_code=201)
def signup(body: SignUp, conn: DB):
    """Create an account; it comes back logged in."""
    return users.signup(conn, body.username, body.password)


@router.post("/login", response_model=Session)
def login(body: Login, conn: DB):
    return users.login(conn, body.username, body.password)


@router.post("/logout", status_code=204)
def logout(me: Me, token: Token, conn: DB):
    users.logout(conn, token.credentials)


@router.get("/users", response_model=list[User])
def demo_accounts(conn: DB):
    """The seeded demo accounts, for the login page's one-click buttons (password: demo-password)."""
    return users.demo_users(conn)


@router.get("/me", response_model=User)
def whoami(me: Me):
    """The user behind the token, e.g. to restore a login when the page reloads."""
    return me


@router.delete("/users/{user_id}", status_code=204)
def delete_account(user_id: UserId, conn: DB):
    users.delete(conn, user_id)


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
    return ratings.upsert(conn, user_id, movie_id, body.rating, body.review)


@router.delete("/users/{user_id}/ratings/{movie_id}", status_code=204)
def delete_rating(user_id: UserId, movie_id: int, conn: DB):
    ratings.delete(conn, user_id, movie_id)


@router.get("/users/{user_id}/saved", response_model=list[Movie])
def list_saved(user_id: UserId, conn: DB):
    return saved.for_user(conn, user_id)


@router.post("/users/{user_id}/saved", status_code=204)
def save_movie(user_id: UserId, body: SaveIn, conn: DB):
    saved.add(conn, user_id, body.movie_id)


@router.delete("/users/{user_id}/saved/{movie_id}", status_code=204)
def unsave_movie(user_id: UserId, movie_id: int, conn: DB):
    saved.remove(conn, user_id, movie_id)


@router.get("/users/{user_id}/watched", response_model=list[Movie])
def list_watched(user_id: UserId, conn: DB):
    return watched.for_user(conn, user_id)


@router.put("/users/{user_id}/watched/{movie_id}", status_code=204)
def mark_watched(user_id: UserId, movie_id: int, conn: DB):
    """Idempotent; takes the movie off the watchlist. 400 if it isn't out yet."""
    watched.add(conn, user_id, movie_id)


@router.delete("/users/{user_id}/watched/{movie_id}", status_code=204)
def unmark_watched(user_id: UserId, movie_id: int, conn: DB):
    """Also deletes the user's rating and review of it."""
    watched.remove(conn, user_id, movie_id)
