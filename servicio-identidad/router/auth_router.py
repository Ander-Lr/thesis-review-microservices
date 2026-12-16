from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from adaptadores.proveedor_identidad import ErrorAutenticacion
from config import claves
from config.database import obtener_db
from controllers import auth_controller
from controllers.auth_controller import OperacionNoPermitida, SegundoFactorRequerido
from models.usuario import Perfil, Usuario
from router.seguridad import usuario_actual
from schemas.auth import (CodigoEntrada, ConfiguracionSegundoFactor, ContextoEntrada, DesafioSalida, LoginEntrada,
                          PerfilEntrada, PerfilSalida, SegundoPasoEntrada, SesionSalida)

router = APIRouter(prefix="/auth", tags=["autenticacion"])


@router.post("/login", response_model=SesionSalida | DesafioSalida)
def login(datos: LoginEntrada, db: Session = Depends(obtener_db)):
    try:
        return auth_controller.iniciar_sesion(db, datos.correo, datos.clave)
    except ErrorAutenticacion as error:
        raise HTTPException(status_code=401, detail=str(error))


# Segundo paso del inicio de sesión; es público porque aún no hay token de acceso
@router.post("/login/segundo-factor", response_model=SesionSalida)
def login_segundo_factor(datos: SegundoPasoEntrada, db: Session = Depends(obtener_db)):
    try:
        return auth_controller.completar_segundo_factor(db, datos.desafio, datos.codigo)
    except ErrorAutenticacion as error:
        raise HTTPException(status_code=401, detail=str(error))


@router.post("/contexto")
def contexto(datos: ContextoEntrada, usuario=Depends(usuario_actual), db: Session = Depends(obtener_db)):
    try:
        token = auth_controller.elegir_contexto(db, int(usuario["sub"]), datos.carrera_id)
    except SegundoFactorRequerido:
        raise HTTPException(status_code=403, detail="Active la verificación en dos pasos para usar este rol")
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


def _usuario_de(token, db: Session) -> Usuario:
    usuario = db.get(Usuario, int(token["sub"]))
    if usuario is None or not usuario.activo:
        raise HTTPException(status_code=401, detail="Sesión inválida o expirada")
    return usuario


def _perfil(db: Session, usuario: Usuario):
    asignaciones = auth_controller.roles_activos(db, usuario.id)
    perfil = db.get(Perfil, usuario.id)
    return {
        "id": usuario.id, "correo": usuario.correo, "nombre": usuario.nombre, "tipo": usuario.tipo,
        "telefono": perfil.telefono if perfil else None,
        "segundo_factor_activo": auth_controller.factor_activo(db, usuario.id) is not None,
        "segundo_factor_obligatorio": auth_controller.exige_segundo_factor(asignaciones),
        "roles": asignaciones,
    }


@router.get("/perfil", response_model=PerfilSalida)
def ver_perfil(token=Depends(usuario_actual), db: Session = Depends(obtener_db)):
    return _perfil(db, _usuario_de(token, db))


@router.patch("/perfil")
def editar_perfil(datos: PerfilEntrada, token=Depends(usuario_actual), db: Session = Depends(obtener_db)):
    usuario = _usuario_de(token, db)
    if datos.nombre is not None:
        usuario.nombre = datos.nombre.strip()
    if datos.telefono is not None:
        perfil = db.get(Perfil, usuario.id) or Perfil(usuario_id=usuario.id)
        perfil.telefono = datos.telefono.strip() or None
        db.add(perfil)
    db.commit()
    # Nuevo token con el nombre actualizado y el mismo contexto y vencimiento que el anterior
    nuevo = claves.emitir_token(usuario, token.get("carrera_id"), token.get("roles", []), vence=token["exp"])
    return {"perfil": PerfilSalida.model_validate(_perfil(db, usuario)), "token": nuevo}


@router.post("/segundo-factor/configurar", response_model=ConfiguracionSegundoFactor)
def configurar_segundo_factor(token=Depends(usuario_actual), db: Session = Depends(obtener_db)):
    try:
        return auth_controller.configurar_segundo_factor(db, _usuario_de(token, db))
    except OperacionNoPermitida as error:
        raise HTTPException(status_code=409, detail=str(error))


@router.post("/segundo-factor/activar")
def activar_segundo_factor(datos: CodigoEntrada, token=Depends(usuario_actual), db: Session = Depends(obtener_db)):
    try:
        auth_controller.activar_segundo_factor(db, _usuario_de(token, db), datos.codigo)
    except OperacionNoPermitida as error:
        raise HTTPException(status_code=409, detail=str(error))
    except ErrorAutenticacion as error:
        raise HTTPException(status_code=400, detail=str(error))
    return {"mensaje": "Verificación en dos pasos activada"}


@router.post("/segundo-factor/desactivar")
def desactivar_segundo_factor(datos: CodigoEntrada, token=Depends(usuario_actual), db: Session = Depends(obtener_db)):
    try:
        auth_controller.desactivar_segundo_factor(db, _usuario_de(token, db), datos.codigo)
    except OperacionNoPermitida as error:
        raise HTTPException(status_code=409, detail=str(error))
    except ErrorAutenticacion as error:
        raise HTTPException(status_code=400, detail=str(error))
    return {"mensaje": "Verificación en dos pasos desactivada"}
