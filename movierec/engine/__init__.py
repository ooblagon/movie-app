"""Recommendation engine: NumPy only, no database access (the services pass the data in)."""
from movierec.engine.catalog import Catalog, build_catalog, load_from_db
from movierec.engine.config import EngineConfig
from movierec.engine.algorithm import UserInput, recommend
