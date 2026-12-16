import jwt
from sqlalchemy.orm import Session

from adaptadores import proveedor_identidad, segundo_factor
from adaptadores.proveedor_identidad import ErrorAutenticacion
from config import claves
from models.usuario import AsignacionRol, SegundoFactor, Usuario

# Roles que califican o administran y por eso exigen verificación en dos pasos
ROLES_CON_SEGUNDO_FACTOR = {"docente", "director_carrera", "director_departamento", "biblioteca", "administrador"}


class SegundoFactorRequerido(Exception):
    pass


class OperacionNoPermitida(Exception):
    pass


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


def exige_segundo_factor(asignaciones) -> bool:
    return any(a.rol in ROLES_CON_SEGUNDO_FACTOR for a in asignaciones)


def factor_activo(db: Session, usuario_id: int) -> SegundoFactor | None:
    factor = db.get(SegundoFactor, usuario_id)
    return factor if factor is not None and factor.activo else None


def _sesion(db: Session, usuario: Usuario):
    asignaciones = roles_activos(db, usuario.id)
    return {
        # El primer token no tiene carrera, solo sirve para elegir el contexto o configurar la cuenta
        "token": claves.emitir_token(usuario, None, []),
        "usuario": usuario,
        "contextos": contextos_de(asignaciones),
        "debe_activar_segundo_factor": exige_segundo_factor(asignaciones) and factor_activo(db, usuario.id) is None,
    }


def iniciar_sesion(db: Session, correo: str, clave: str):
    correo = correo.strip().lower()
    usuario = db.query(Usuario).filter(Usuario.correo == correo, Usuario.activo.is_(True)).first()
    if usuario is None:
        # Mismo mensaje que una clave incorrecta para no revelar que cuentas existen
        raise ErrorAutenticacion("Correo o contraseña incorrectos")

    proveedor_identidad.autenticar(correo, clave)
    if factor_activo(db, usuario.id):
        return {"requiere_segundo_factor": True, "desafio": claves.emitir_desafio(usuario)}
    proveedor_identidad.limpiar_intentos(correo)
    return _sesion(db, usuario)


def _comprobar_codigo(db: Session, usuario: Usuario, factor: SegundoFactor, codigo: str):
    proveedor_identidad.comprobar_bloqueo(usuario.correo)
    paso = segundo_factor.verificar(segundo_factor.descifrar(factor.secreto_cifrado), codigo, factor.ultimo_paso)
    if paso is None:
        proveedor_identidad.registrar_fallo(usuario.correo)
        raise ErrorAutenticacion("Código incorrecto o vencido, revise su app autenticadora")
    factor.ultimo_paso = paso
    proveedor_identidad.limpiar_intentos(usuario.correo)


def completar_segundo_factor(db: Session, desafio: str, codigo: str):
    try:
        datos = claves.leer_desafio(desafio)
    except jwt.InvalidTokenError:
        raise ErrorAutenticacion("La verificación venció, inicie sesión de nuevo")
    usuario = db.get(Usuario, int(datos["sub"]))
    factor = factor_activo(db, usuario.id) if usuario is not None and usuario.activo else None
    if factor is None:
        raise ErrorAutenticacion("La verificación venció, inicie sesión de nuevo")
    _comprobar_codigo(db, usuario, factor, codigo)
    db.commit()
    return _sesion(db, usuario)


def elegir_contexto(db: Session, usuario_id: int, carrera_id: int | None):
    usuario = db.get(Usuario, usuario_id)
    if usuario is None or not usuario.activo:
        return None
    contexto = next((c for c in contextos_de(roles_activos(db, usuario_id)) if c["carrera_id"] == carrera_id), None)
    if contexto is None:
        return None
    # La regla se aplica aquí y no solo en la interfaz: sin segundo factor no hay token con estos roles
    if ROLES_CON_SEGUNDO_FACTOR & set(contexto["roles"]) and factor_activo(db, usuario_id) is None:
        raise SegundoFactorRequerido()
    return claves.emitir_token(usuario, carrera_id, contexto["roles"])


def configurar_segundo_factor(db: Session, usuario: Usuario):
    if factor_activo(db, usuario.id):
        raise OperacionNoPermitida("La verificación en dos pasos ya está activa")
    secreto = segundo_factor.nuevo_secreto()
    factor = db.get(SegundoFactor, usuario.id) or SegundoFactor(usuario_id=usuario.id)
    factor.secreto_cifrado = segundo_factor.cifrar(secreto)
    factor.activo = False
    factor.ultimo_paso = None
    db.add(factor)
    db.commit()
    uri = segundo_factor.uri_configuracion(secreto, usuario.correo)
    return {"secreto": secreto, "uri": uri, "qr": segundo_factor.qr_svg(uri)}


def activar_segundo_factor(db: Session, usuario: Usuario, codigo: str):
    factor = db.get(SegundoFactor, usuario.id)
    if factor is None or factor.activo:
        raise OperacionNoPermitida("Primero genere el código QR")
    _comprobar_codigo(db, usuario, factor, codigo)
    factor.activo = True
    db.commit()


def desactivar_segundo_factor(db: Session, usuario: Usuario, codigo: str):
    factor = factor_activo(db, usuario.id)
    if factor is None:
        raise OperacionNoPermitida("La verificación en dos pasos no está activa")
    if exige_segundo_factor(roles_activos(db, usuario.id)):
        raise OperacionNoPermitida("Su rol exige verificación en dos pasos, no puede desactivarla")
    _comprobar_codigo(db, usuario, factor, codigo)
    db.delete(factor)
    db.commit()


# El administrador la reinicia cuando alguien pierde su teléfono
def reiniciar_segundo_factor(db: Session, usuario_id: int) -> bool:
    factor = db.get(SegundoFactor, usuario_id)
    if factor is None:
        return False
    db.delete(factor)
    db.commit()
    return True
