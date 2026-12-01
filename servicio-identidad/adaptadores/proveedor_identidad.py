# Adaptador del proveedor de identidad institucional
# Aqui se simula el inicio de sesion unico de la ESPE
# En produccion se reemplaza por OpenID Connect sin tocar el resto del servicio
# El sistema nunca guarda contraseñas propias
import hmac
import os
import time

CLAVE_DEMO = os.getenv("IDP_CLAVE_DEMO", "Espe2026")
OTP_DEMO = os.getenv("IDP_OTP_DEMO", "123456")
DOMINIO = "@espe.edu.ec"
MAX_INTENTOS = 5
BLOQUEO_SEGUNDOS = 900

# Intentos fallidos por correo para frenar ataques de fuerza bruta
_intentos = {}


class ErrorAutenticacion(Exception):
    pass


def _registrar_fallo(correo):
    registro = _intentos.setdefault(correo, {"fallos": 0, "bloqueado_hasta": 0})
    registro["fallos"] += 1
    if registro["fallos"] >= MAX_INTENTOS:
        registro["bloqueado_hasta"] = time.time() + BLOQUEO_SEGUNDOS
        registro["fallos"] = 0


def autenticar(correo, clave, codigo_otp, requiere_segundo_factor):
    if not correo.endswith(DOMINIO):
        raise ErrorAutenticacion("Use su cuenta institucional")

    registro = _intentos.get(correo)
    if registro and registro["bloqueado_hasta"] > time.time():
        raise ErrorAutenticacion("Cuenta bloqueada por intentos fallidos, intente en 15 minutos")

    if not hmac.compare_digest(clave.encode(), CLAVE_DEMO.encode()):
        _registrar_fallo(correo)
        raise ErrorAutenticacion("Credenciales incorrectas")

    if requiere_segundo_factor:
        if not codigo_otp:
            raise ErrorAutenticacion("Ingrese el código de segundo factor")
        if not hmac.compare_digest(codigo_otp.encode(), OTP_DEMO.encode()):
            _registrar_fallo(correo)
            raise ErrorAutenticacion("Código de segundo factor incorrecto")

    _intentos.pop(correo, None)
