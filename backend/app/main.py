from fastapi import Depends, FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.deps import get_raw_db
from app.core.rate_limit import rate_limit_api
from app.modules.actions.router import router as actions_router
from app.modules.audit.router import router as audit_router
from app.modules.auth.router import router as auth_router
from app.modules.cases.router import router as cases_router
from app.modules.clients.router import router as clients_router
from app.modules.connectors.router import router as connectors_router
from app.modules.ingestion.router import router as ingestion_router
from app.modules.metrics.router import router as metrics_router
from app.modules.portal.router import router as portal_router
from app.modules.reports.router import router as reports_router
from app.modules.simulator.router import router as simulator_router
from app.modules.users.router import router as users_router

# Validate settings on import (fails fast in production if dev secrets are left in place)
settings = get_settings()
allowed_origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]

app = FastAPI(
    title="NightShift SOC API",
    version="0.1.0",
    description="Multi-tenant defensive AI Security Operations platform",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def security_headers_middleware(request: Request, call_next) -> Response:
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


@app.get("/health", tags=["system"])
def health(db: Session = Depends(get_raw_db)) -> dict[str, str]:
    current_user = db.execute(text("SELECT current_user")).scalar_one()
    return {
        "status": "ok",
        "database": "ok",
        "db_user": str(current_user),
    }


api_dependencies = [Depends(rate_limit_api)]
app.include_router(auth_router, prefix="/api/v1", dependencies=api_dependencies)
app.include_router(clients_router, prefix="/api/v1", dependencies=api_dependencies)
app.include_router(connectors_router, prefix="/api/v1", dependencies=api_dependencies)
app.include_router(users_router, prefix="/api/v1", dependencies=api_dependencies)
app.include_router(audit_router, prefix="/api/v1", dependencies=api_dependencies)
app.include_router(ingestion_router, prefix="/api/v1", dependencies=api_dependencies)
app.include_router(simulator_router, prefix="/api/v1", dependencies=api_dependencies)
app.include_router(cases_router, prefix="/api/v1", dependencies=api_dependencies)
app.include_router(actions_router, prefix="/api/v1", dependencies=api_dependencies)
app.include_router(reports_router, prefix="/api/v1", dependencies=api_dependencies)
app.include_router(portal_router, prefix="/api/v1", dependencies=api_dependencies)
app.include_router(metrics_router, prefix="/api/v1", dependencies=api_dependencies)
