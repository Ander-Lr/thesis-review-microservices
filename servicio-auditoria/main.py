import os
import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI

from config.database import Base, engine
from consumidor import consumir
from models.bitacora import SOLO_AGREGAR
from router.auditoria_router import router as auditoria_router

ENVIRONMENT = os.getenv("ENVIRONMENT", "production")
ENABLE_DOCS = ENVIRONMENT == "development"


@asynccontextmanager
async def ciclo_vida(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    if engine.dialect.name == "postgresql":
        with engine.begin() as conexion:
            conexion.execute(SOLO_AGREGAR)
    threading.Thread(target=consumir, daemon=True).start()
    yield


app = FastAPI(
    title="Servicio Auditoría",
    description="Bitácora inmutable de todas las acciones del sistema",
    version="1.0",
    lifespan=ciclo_vida,
    docs_url="/docs" if ENABLE_DOCS else None,
    openapi_url="/openapi.json" if ENABLE_DOCS else None,
    swagger_ui_parameters={"url": "/openapi/auditoria.json"},
)
app.include_router(auditoria_router, prefix="/api")


@app.get("/salud")
def salud():
    return {"estado": "activo", "servicio": "auditoria"}
