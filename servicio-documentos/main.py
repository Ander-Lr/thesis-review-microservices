import os
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request

import saga
from config.database import Base, engine
from config.eventos import ciclo_outbox, consumir, en_segundo_plano
from models.version import PROTECCION_INMUTABLE
from router.version_router import router as version_router

ENVIRONMENT = os.getenv("ENVIRONMENT", "production")
ENABLE_DOCS = ENVIRONMENT == "development"


@asynccontextmanager
async def ciclo_vida(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    if engine.dialect.name == "postgresql":
        with engine.begin() as conexion:
            conexion.execute(PROTECCION_INMUTABLE)
    en_segundo_plano(ciclo_outbox)
    en_segundo_plano(consumir, "documentos.saga", ["trabajo.estado_cambiado"], saga.manejar)
    yield


app = FastAPI(
    title="Servicio Documentos",
    description="Versiones Word y LaTeX, PDF, comparación, integridad y versión final",
    version="1.0",
    lifespan=ciclo_vida,
    docs_url="/docs" if ENABLE_DOCS else None,
    openapi_url="/openapi.json" if ENABLE_DOCS else None,
    swagger_ui_parameters={"url": "/openapi/documentos.json"},
)


# Registra cada solicitud con su identificador de correlación
@app.middleware("http")
async def correlacion(request: Request, call_next):
    cid = request.headers.get("x-correlation-id") or str(uuid.uuid4())
    respuesta = await call_next(request)
    respuesta.headers["X-Correlation-Id"] = cid
    print(f"{cid} {request.method} {request.url.path} {respuesta.status_code}")
    return respuesta


app.include_router(version_router, prefix="/api")


@app.get("/salud")
def salud():
    return {"estado": "activo", "servicio": "documentos"}
