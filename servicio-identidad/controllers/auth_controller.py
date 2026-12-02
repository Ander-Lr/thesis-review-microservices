from sqlalchemy.orm import Session

from adaptadores import proveedor_identidad
from config import claves
from models.usuario import AsignacionRol, Usuario

# Roles que califican o administran y por eso exigen segundo factor
ROLES_CON_SEGUNDO_FACTOR = {"docente", "director_carrera", "director_departamento", "biblioteca", "administrador"}
ROLES_GLOBALES = {"administrador", "biblioteca"}


def roles_activos(db: Session, usuario_id: int):
    return db.query(AsignacionRol).filter(AsignacionRol.usuario_id == usuario_id, AsignacionRol.activo.is_(True)).all()


def contextos_de(asignaciones):
    globales = sorted({a.rol for a in asignaciones if a.carrera_id is None})
    por_carrera = {}
    for asignacion in asignaciones:
        if asignacion.carrera_id is not None:
            por_carrera.setdefault(asignacion.carrera_id, set()).add(asignacion.rol)
    contextos = [{"carrera_id": c, "roles": sorted(r | set(globales))} for c, r in sorted(por_carrera.items())]
    if globales:
        contextos.append({"carrera_id": None, "roles": globales})
    return contextos


def iniciar_sesion(db: Session, correo: str, clave: str, codigo_otp: str | None):
    correo = correo.strip().lower()
    usuario = db.query(Usuario).filter(Usuario.correo == correo, Usuario.activo.is_(True)).first()
    if usuario is None:
        # Mismo mensaje que una clave incorrecta para no revelar que cuentas existen
        raise proveedor_identidad.ErrorAutenticacion("Credenciales incorrectas")

    asignaciones = roles_activos(db, usuario.id)
    requiere_otp = any(a.rol in ROLES_CON_SEGUNDO_FACTOR for a in asignaciones)
    proveedor_identidad.autenticar(correo, clave, codigo_otp, requiere_otp)

    contextos = contextos_de(asignaciones)
    # El primer token no tiene carrera, solo sirve para elegir el contexto
    token = claves.emitir_token(usuario, None, [])
    return {"token": token, "usuario": usuario, "contextos": contextos}


def elegir_contexto(db: Session, usuario_id: int, carrera_id: int | None):
    usuario = db.get(Usuario, usuario_id)
    if usuario is None or not usuario.activo:
        return None
    contexto = next((c for c in contextos_de(roles_activos(db, usuario_id)) if c["carrera_id"] == carrera_id), None)
    if contexto is None:
        return None
    return claves.emitir_token(usuario, carrera_id, contexto["roles"])
