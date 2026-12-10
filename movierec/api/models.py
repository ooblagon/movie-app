"""JSON shapes from the API contract (CLAUDE.md), matching frontend/lib/types.ts. They also drive /docs."""
from datetime import date, datetime

from pydantic import BaseModel, Field


Username = Field(pattern=r"^[A-Za-z0-9_]{3,30}$")


class SignUp(BaseModel):
    username: str = Username
    password: str = Field(min_length=8, max_length=128)  # the cap keeps hashing cheap to refuse


class Login(BaseModel):
    username: str = Username
    password: str = Field(min_length=1, max_length=128)


class User(BaseModel):
    user_id: int
    username: str


class Session(User):
    token: str  # send back as `Authorization: Bearer <token>`


class Genre(BaseModel):
    genre_id: int
    name: str


class Country(BaseModel):
    code: str
    name: str


class Preferences(BaseModel):
    genre_ids: list[int] = []
    country_codes: list[str] = []
    movie_ids: list[int] = Field([], max_length=50)  # movies picked as liked, e.g. during onboarding
    provider_ids: list[int] = []  # streaming services the user has
    min_rating: float | None = Field(None, ge=0, le=10)


class Provider(BaseModel):
    provider_id: int
    name: str
    logo_path: str | None        # TMDb image path
    movie_count: int             # movies it streams in the snapshot


class Movie(BaseModel):
    movie_id: int
    tmdb_id: int | None
    title: str
    release_date: date | None
    is_released: bool            # release_date is today or earlier (MySQL's CURDATE()), or unknown
    runtime_min: int | None
    overview: str | None
    genres: list[str]
    countries: list[str]
    providers: list[str]         # streaming services (subscription) that carry it, US
    poster_path: str | None      # TMDb image paths; the frontend builds the URLs and picks sizes
    backdrop_path: str | None
    logo_path: str | None
    video_key: str | None        # YouTube key for the hover clip
    vote_average: float          # TMDb's average (0-10)
    vote_count: int
    imdb_rating: float | None    # from OMDb, only for enriched movies
    age_rating: str | None       # from OMDb, e.g. "PG-13"
    awards: str | None           # from OMDb
    avg_rating: float | None     # our users' 1-5 average
    rating_count: int
    user_stars: int | None = None
    is_saved: bool = False
    is_watched: bool = False


class MoviePage(BaseModel):
    items: list[Movie]
    next_offset: int | None


class RatingIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    review: str | None = Field(None, max_length=500)


class Rating(BaseModel):
    movie_id: int
    rating: int
    review: str | None
    updated_at: datetime


class RatedMovie(Movie):
    rating: int
    review: str | None
    updated_at: datetime


class SaveIn(BaseModel):
    movie_id: int


class ScoredMovie(Movie):
    score: float


class Taste(BaseModel):
    taste_no: int
    label: str
    because: list[str]
    movies: list[ScoredMovie]


class Recommendations(BaseModel):
    run_id: int
    created_at: datetime
    on_my_services: bool         #has movies on the user's streaming services
    tastes: list[Taste]
