import json

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from config.database import obtener_db
from config.seguridad import requiere_roles
from consumidor import verificar_cadena
from models.bitacora import Registro, TrabajoCarrera

router = APIRouter(prefix="/auditoria", tags=["auditoria"])


@router.get("")
def consultar(trabajo_id: int | None = None, tipo: str | None = None, limite: int = Query(100, ge=1, le=500),
              usuario=Depends(requiere_roles("director_carrera", "administrador")), db: Session = Depends(obtener_db)):
    consulta = db.query(Registro)
    # El director solo ve los trabajos de su carrera
    if "administrador" not in usuario["roles"]:
        trabajos = db.query(TrabajoCarrera.trabajo_id).filter(TrabajoCarrera.carrera_id == usuario["carrera_id"])
        consulta = consulta.filter(Registro.trabajo_id.in_(trabajos))
    if trabajo_id is not None:
        consulta = consulta.filter(Registro.trabajo_id == trabajo_id)
    if tipo:
        consulta = consulta.filter(Registro.tipo == tipo)
    registros = consulta.order_by(Registro.id.desc()).limit(limite).all()
    return [{
        "id": r.id, "tipo": r.tipo, "trabajo_id": r.trabajo_id, "actor": r.actor_nombre, "fecha": r.fecha,
        "correlacion_id": r.correlacion_id, "datos": json.loads(r.contenido).get("datos"), "hash": r.hash,
    } for r in registros]


@router.get("/verificacion")
def verificar(usuario=Depends(requiere_roles("administrador")), db: Session = Depends(obtener_db)):
    return verificar_cadena(db)


# No existen rutas para editar o borrar, la bitacora solo crece
@router.api_route("", methods=["PUT", "PATCH", "DELETE"], include_in_schema=False)
def prohibido():
    raise HTTPException(status_code=405, detail="La bitácora de auditoría es inmutable")
