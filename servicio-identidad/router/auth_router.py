from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from adaptadores.proveedor_identidad import ErrorAutenticacion
from config import claves
from config.database import obtener_db
from controllers import auth_controller
from router.seguridad import usuario_actual
from schemas.auth import ContextoEntrada, LoginEntrada, SesionSalida

router = APIRouter(prefix="/auth", tags=["autenticacion"])


@router.post("/login", response_model=SesionSalida)
def login(datos: LoginEntrada, db: Session = Depends(obtener_db)):
    try:
        return auth_controller.iniciar_sesion(db, datos.correo, datos.clave, datos.codigo_otp)
    except ErrorAutenticacion as error:
        raise HTTPException(status_code=401, detail=str(error))


@router.post("/contexto")
def contexto(datos: ContextoEntrada, usuario=Depends(usuario_actual), db: Session = Depends(obtener_db)):
    token = auth_controller.elegir_contexto(db, int(usuario["sub"]), datos.carrera_id)
    if token is None:
        raise HTTPException(status_code=403, detail="No tiene roles en ese contexto")
    return {"token": token}


@router.get("/yo")
def yo(usuario=Depends(usuario_actual)):
    return usuario


# Clave pública para que el gateway y los servicios verifiquen los tokens
@router.get("/jwks")
def jwks():
    return claves.jwks()
