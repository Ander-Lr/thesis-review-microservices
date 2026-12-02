import os
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request

from config.database import Base, SessionLocal, engine
from router.auth_router import router as auth_router
from router.usuario_router import router as usuario_router
from semilla import cargar_semilla

ENVIRONMENT = os.getenv("ENVIRONMENT", "production")
ENABLE_DOCS = ENVIRONMENT == "development"


@asynccontextmanager
async def ciclo_vida(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        cargar_semilla(db)
    yield


app = FastAPI(
    title="Servicio Identidad",
    description="Inicio de sesión institucional, roles por contexto y emisión de tokens",
    version="1.0",
    lifespan=ciclo_vida,
    docs_url="/docs" if ENABLE_DOCS else None,
    openapi_url="/openapi.json" if ENABLE_DOCS else None,
    swagger_ui_parameters={"url": "/openapi/identidad.json"},
)


# Registra cada solicitud con su identificador de correlación
@app.middleware("http")
async def correlacion(request: Request, call_next):
    cid = request.headers.get("x-correlation-id") or str(uuid.uuid4())
    respuesta = await call_next(request)
    respuesta.headers["X-Correlation-Id"] = cid
    print(f"{cid} {request.method} {request.url.path} {respuesta.status_code}")
    return respuesta


app.include_router(auth_router, prefix="/api")
app.include_router(usuario_router, prefix="/api")


@app.get("/salud")
def salud():
    return {"estado": "activo", "servicio": "identidad"}
