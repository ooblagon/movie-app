"""Recommendations, dismissing them, and personalized upcoming releases (use cases 2-4)."""
from fastapi import APIRouter, Query

from movierec.api.deps import DB, UserId
from movierec.api.models import Movie, Recommendations
from movierec.services import recs

router = APIRouter(tags=["recommendations"])

Country = Query(None, pattern="^[A-Z]{2}$")
MinRating = Query(None, ge=0, le=10)
AnyService = Query(False, description="Also movies that aren't on the user's streaming services")


@router.get("/users/{user_id}/recommendations", response_model=Recommendations)
def recommendations(user_id: UserId, conn: DB, genre: str | None = None, country: str | None = Country,
                    min_rating: float | None = MinRating, year: int | None = None, any_service: bool = AnyService):
    """The latest run (made if there is none). Any filter makes a fresh run instead."""
    if genre is None and country is None and min_rating is None and year is None and not any_service:
        return recs.latest(conn, user_id)
    return recs.generate(conn, user_id, genre, country, min_rating, year, any_service)


@router.post("/users/{user_id}/recommendations", response_model=Recommendations)
def new_recommendations(user_id: UserId, conn: DB, genre: str | None = None, country: str | None = Country,
                        min_rating: float | None = MinRating, year: int | None = None,
                        any_service: bool = AnyService):
    return recs.generate(conn, user_id, genre, country, min_rating, year, any_service)


@router.post("/users/{user_id}/recommendations/{movie_id}/dismiss", status_code=204)
def dismiss(user_id: UserId, movie_id: int, conn: DB):
    """"Not tonight": no later run recommends it."""
    recs.dismiss(conn, user_id, movie_id)


@router.delete("/users/{user_id}/recommendations/{movie_id}/dismiss", status_code=204)
def undismiss(user_id: UserId, movie_id: int, conn: DB):
    """Undo a dismissal."""
    recs.dismiss(conn, user_id, movie_id, dismissed=False)


@router.get("/users/{user_id}/upcoming", response_model=list[Movie])
def upcoming(user_id: UserId, conn: DB, limit: int = Query(20, ge=1, le=50)):
    return recs.upcoming(conn, user_id, limit)
