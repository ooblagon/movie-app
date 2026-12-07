"""python -m movierec: start the API."""
import uvicorn

from movierec import config

uvicorn.run("movierec.api.main:app", host=config.API_HOST, port=config.API_PORT)
