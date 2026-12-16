# Verificación en dos pasos con códigos TOTP (RFC 6238)
# Compatible con Google Authenticator, Microsoft Authenticator, Authy y similares
import base64
import hashlib
import hmac
import os
import secrets
import struct
import time
from urllib.parse import quote

import segno
from cryptography.fernet import Fernet

DIGITOS = 6
PERIODO_SEGUNDOS = 30
# Acepta el código anterior y el siguiente por si el reloj del teléfono está desfasado
TOLERANCIA_PASOS = 1
EMISOR = "TesisReview ESPE"

# El secreto se guarda cifrado: quien lea la base de datos no puede generar códigos
_cifrador = Fernet(os.environ["CLAVE_CIFRADO"])


def nuevo_secreto() -> str:
    return base64.b32encode(secrets.token_bytes(20)).decode()


def cifrar(secreto: str) -> str:
    return _cifrador.encrypt(secreto.encode()).decode()


def descifrar(secreto_cifrado: str) -> str:
    return _cifrador.decrypt(secreto_cifrado.encode()).decode()


def codigo_para(secreto: str, paso: int) -> str:
    clave = base64.b32decode(secreto)
    resumen = hmac.new(clave, struct.pack(">Q", paso), hashlib.sha1).digest()
    desplazamiento = resumen[-1] & 0x0F
    numero = struct.unpack(">I", resumen[desplazamiento:desplazamiento + 4])[0] & 0x7FFFFFFF
    return str(numero % 10 ** DIGITOS).zfill(DIGITOS)


def paso_actual(ahora: float | None = None) -> int:
    return int((time.time() if ahora is None else ahora) // PERIODO_SEGUNDOS)


def verificar(secreto: str, codigo: str, ultimo_paso_usado: int | None, ahora: float | None = None) -> int | None:
    """Devuelve el paso del código si es válido; None si no lo es o ya se usó."""
    if not codigo.isdigit() or len(codigo) != DIGITOS:
        return None
    actual = paso_actual(ahora)
    for paso in range(actual - TOLERANCIA_PASOS, actual + TOLERANCIA_PASOS + 1):
        # Un código ya usado no vale otra vez, así no sirve si alguien lo ve
        if ultimo_paso_usado is not None and paso <= ultimo_paso_usado:
            continue
        if hmac.compare_digest(codigo_para(secreto, paso), codigo):
            return paso
    return None


def uri_configuracion(secreto: str, correo: str) -> str:
    etiqueta = quote(f"{EMISOR}:{correo}")
    return f"otpauth://totp/{etiqueta}?secret={secreto}&issuer={quote(EMISOR)}&digits={DIGITOS}&period={PERIODO_SEGUNDOS}"


def qr_svg(uri: str) -> str:
    return segno.make(uri, error="m").svg_data_uri(scale=5, border=2)
