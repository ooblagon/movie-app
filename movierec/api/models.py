"""JSON shapes from the API contract in CLAUDE.md. They also drive the live docs at /docs for the frontend."""
from datetime import date, datetime

from pydantic import BaseModel, Field


class Login(BaseModel):
    username: str = Field(pattern=r"^[A-Za-z0-9_]{3,30}$")


class LoginResult(BaseModel):
    user_id: int
    username: str
    created: bool


class User(BaseModel):
    user_id: int
    username: str


class Genre(BaseModel):
    genre_id: int
    name: str


class Country(BaseModel):
    code: str
    name: str


class Preferences(BaseModel):
    genre_ids: list[int] = []
    country_codes: list[str] = []
    min_rating: float | None = Field(None, ge=0, le=10)


class MovieCard(BaseModel):
    movie_id: int
    title: str
    release_date: date | None
    poster_url: str | None
    vote_average: float
    vote_count: int
    genres: list[str]
    is_saved: bool = False
    user_stars: int | None = None


class MovieDetail(MovieCard):
    overview: str | None
    original_language: str
    countries: list[str]
    popularity: float


class MoviePage(BaseModel):
    items: list[MovieCard]
    next_offset: int | None


class RatingIn(BaseModel):
    stars: int = Field(ge=1, le=5)
    review_text: str | None = Field(None, max_length=2000)


class Rating(BaseModel):
    movie_id: int
    stars: int
    review_text: str | None
    rated_at: datetime


class RatedMovie(MovieCard):
    stars: int
    review_text: str | None
    rated_at: datetime


class ScoredMovie(MovieCard):
    score: float


class Taste(BaseModel):
    taste_no: int
    label: str
    because: list[str]
    movies: list[ScoredMovie]


class Recommendations(BaseModel):
    run_id: int
    created_at: datetime
    tastes: list[Taste]
