from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from config.database import obtener_db
from controllers import auth_controller
from models.usuario import AsignacionRol, Usuario
from router.seguridad import requiere_roles, usuario_actual
from schemas.auth import RolEntrada, RolSalida, UsuarioSalida

router = APIRouter(tags=["usuarios"])


@router.get("/usuarios", response_model=list[UsuarioSalida])
def listar_usuarios(tipo: str | None = None, usuario=Depends(requiere_roles("director_carrera", "administrador")),
                    db: Session = Depends(obtener_db)):
    consulta = db.query(Usuario).filter(Usuario.activo.is_(True))
    if tipo:
        consulta = consulta.filter(Usuario.tipo == tipo)
    # El director solo ve personas con rol en su carrera
    if "administrador" not in usuario["roles"]:
        ids = db.query(AsignacionRol.usuario_id).filter(AsignacionRol.carrera_id == usuario["carrera_id"])
        consulta = consulta.filter(Usuario.id.in_(ids))
    return consulta.order_by(Usuario.nombre).all()


@router.get("/roles", response_model=list[RolSalida])
def listar_roles(usuario_id: int, usuario=Depends(usuario_actual), db: Session = Depends(obtener_db)):
    if str(usuario_id) != usuario["sub"] and "administrador" not in usuario["roles"]:
        raise HTTPException(status_code=403, detail="Solo puede ver sus propios roles")
    return db.query(AsignacionRol).filter(AsignacionRol.usuario_id == usuario_id).all()


@router.post("/roles", response_model=RolSalida, status_code=201)
def asignar_rol(datos: RolEntrada, usuario=Depends(requiere_roles("administrador")), db: Session = Depends(obtener_db)):
    if db.get(Usuario, datos.usuario_id) is None:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    asignacion = AsignacionRol(**datos.model_dump())
    db.add(asignacion)
    db.commit()
    db.refresh(asignacion)
    return asignacion


@router.delete("/roles/{rol_id}")
def retirar_rol(rol_id: int, usuario=Depends(requiere_roles("administrador")), db: Session = Depends(obtener_db)):
    asignacion = db.get(AsignacionRol, rol_id)
    if asignacion is None:
        raise HTTPException(status_code=404, detail="Rol no encontrado")
    # El rol se desactiva y no se borra para conservar el historial
    asignacion.activo = False
    db.commit()
    return {"mensaje": "Rol retirado"}


# Para quien perdió su teléfono: al volver a ingresar se le pide configurar la app otra vez
@router.delete("/usuarios/{usuario_id}/segundo-factor")
def reiniciar_segundo_factor(usuario_id: int, usuario=Depends(requiere_roles("administrador")),
                             db: Session = Depends(obtener_db)):
    if not auth_controller.reiniciar_segundo_factor(db, usuario_id):
        raise HTTPException(status_code=404, detail="El usuario no tiene verificación en dos pasos")
    return {"mensaje": "Verificación en dos pasos reiniciada"}
