# Adaptador del proveedor de identidad institucional
# Aqui se simula el inicio de sesion unico de la ESPE
# En produccion se reemplaza por OpenID Connect sin tocar el resto del servicio
# El sistema nunca guarda contraseñas propias
import hmac
import os
import time

CLAVE_DEMO = os.getenv("IDP_CLAVE_DEMO", "Espe2026")
DOMINIO = "@espe.edu.ec"
MAX_INTENTOS = 5
BLOQUEO_SEGUNDOS = 900

# Intentos fallidos por correo para frenar ataques de fuerza bruta
# Cuenta tanto contraseñas como códigos de verificación incorrectos
# shortcut: vive en memoria del proceso, pasar a Redis si se ejecuta más de una réplica
_intentos = {}


class ErrorAutenticacion(Exception):
    pass


def registrar_fallo(correo):
    registro = _intentos.setdefault(correo, {"fallos": 0, "bloqueado_hasta": 0})
    registro["fallos"] += 1
    if registro["fallos"] >= MAX_INTENTOS:
        registro["bloqueado_hasta"] = time.time() + BLOQUEO_SEGUNDOS
        registro["fallos"] = 0


def comprobar_bloqueo(correo):
    registro = _intentos.get(correo)
    if registro and registro["bloqueado_hasta"] > time.time():
        raise ErrorAutenticacion("Cuenta bloqueada por intentos fallidos, intente en 15 minutos")


def limpiar_intentos(correo):
    _intentos.pop(correo, None)


def autenticar(correo, clave):
    if not correo.endswith(DOMINIO):
        raise ErrorAutenticacion("Use su cuenta institucional @espe.edu.ec")
    comprobar_bloqueo(correo)
    if not hmac.compare_digest(clave.encode(), CLAVE_DEMO.encode()):
        registrar_fallo(correo)
        raise ErrorAutenticacion("Correo o contraseña incorrectos")
