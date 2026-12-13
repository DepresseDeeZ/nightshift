from functools import lru_cache

from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings


@lru_cache
def get_app_engine() -> Engine:
    url = get_settings().database_url
    connect_args = {"prepare_threshold": None} if "-pooler." in url else {}
    return create_engine(
        url,
        pool_pre_ping=True,
        pool_recycle=300,
        connect_args=connect_args,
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
