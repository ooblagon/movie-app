"""Recommendations, dismissing them, and upcoming releases (use cases 2-4)."""
from fastapi import APIRouter, Query

from movierec.api.deps import DB, UserId
from movierec.api.models import MovieCard, Recommendations
from movierec.services import recs

router = APIRouter(tags=["recommendations"])


@router.get("/users/{user_id}/recommendations", response_model=Recommendations)
def latest_recommendations(user_id: UserId, conn: DB):
    return recs.latest(conn, user_id)


@router.post("/users/{user_id}/recommendations", response_model=Recommendations)
def new_recommendations(user_id: UserId, conn: DB):
    return recs.generate(conn, user_id)


@router.post("/users/{user_id}/recommendations/{movie_id}/dismiss", status_code=204)
def dismiss(user_id: UserId, movie_id: int, conn: DB):
    recs.dismiss(conn, user_id, movie_id)


@router.get("/users/{user_id}/upcoming", response_model=list[MovieCard])
def upcoming(user_id: UserId, conn: DB, limit: int = Query(20, ge=1, le=50)):
    return recs.upcoming(conn, user_id, limit)
