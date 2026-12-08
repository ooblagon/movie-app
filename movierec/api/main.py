"""The FastAPI app: CORS, routers and error handling. Run with `python -m movierec`."""
import logging
from contextlib import asynccontextmanager

import pymysql
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from movierec import config, db
from movierec.api import catalog, recs, users
from movierec.services import ServiceError
from movierec.services import recs as services_recs

log = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app):
    """Load the engine's catalog at startup so the first recommendation request is fast."""
    if config.MYSQL is not None:
        try:
            with db.connect() as conn:
                services_recs.catalog(conn)
        except pymysql.MySQLError as exc:
            log.warning("Catalog not loaded at startup (%s); it will load on first use", exc.args)
    yield


app = FastAPI(title="Movie Recommender API", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
for module in (catalog, users, recs):
    app.include_router(module.router, prefix="/api")


@app.get("/api/health")
def health():
    return {"api": "ok", "db": db.ping()}


@app.exception_handler(ServiceError)
def service_error(request, exc):
    headers = {"WWW-Authenticate": "Bearer"} if exc.status == 401 else None  # what HTTP expects with a 401
    return JSONResponse({"detail": str(exc)}, status_code=exc.status, headers=headers)


MYSQL_ERRORS = {  # MySQL error number -> (HTTP status, message)
    1062: (409, "Already exists"),
    1216: (404, "Unknown id"),  # a foreign key fails: MySQL sends 1216 or 1452 depending on privileges
    1452: (404, "Unknown id"),
    3819: (400, "Value out of range"),  # a CHECK constraint failed
    2003: (503, "Database unavailable"),
}


@app.exception_handler(pymysql.MySQLError)
def mysql_error(request, exc):
    code = exc.args[0] if exc.args else None
    if code == 1644:  # SIGNAL SQLSTATE '45000' in a procedure: its message is meant for the user
        return JSONResponse({"detail": exc.args[1]}, status_code=400)
    if code in MYSQL_ERRORS:
        status, message = MYSQL_ERRORS[code]
        return JSONResponse({"detail": message}, status_code=status)
    log.error("MySQL error on %s %s: %s", request.method, request.url.path, exc.args)
    return JSONResponse({"detail": "Internal error"}, status_code=500)
