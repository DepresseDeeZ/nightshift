from functools import lru_cache

from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings


@lru_cache
def get_app_engine() -> Engine:
    return create_engine(
        get_settings().database_url,
        pool_pre_ping=True,
        pool_recycle=300,
    )


@lru_cache
def get_owner_engine() -> Engine:
    return create_engine(
        get_settings().database_owner_url,
        pool_pre_ping=True,
        pool_recycle=300,
    )


def get_session_factory() -> sessionmaker:
    return sessionmaker(bind=get_app_engine(), autocommit=False, autoflush=False)
