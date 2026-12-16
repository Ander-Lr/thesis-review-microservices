import json
import os
from datetime import datetime, timedelta, timezone

import jwt
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from jwt.algorithms import RSAAlgorithm

# Solo este servicio guarda la clave privada y firma los tokens
# Los demás servicios verifican la firma con la clave pública publicada en el JWKS
RUTA = os.getenv("RUTA_CLAVE_PRIVADA", "claves/privada.pem")
KID = "identidad-1"
EMISOR = "servicio-identidad"
AUDIENCIA = "sistema-tesis"
MINUTOS = int(os.getenv("TOKEN_MINUTOS", "60"))
# El desafío del segundo paso usa otra audiencia, así no sirve como token de acceso
AUDIENCIA_DESAFIO = "sistema-tesis-segundo-factor"
MINUTOS_DESAFIO = 5


def _cargar_o_crear():
    if os.path.exists(RUTA):
        with open(RUTA, "rb") as archivo:
            return serialization.load_pem_private_key(archivo.read(), password=None)
    clave = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    os.makedirs(os.path.dirname(RUTA) or ".", exist_ok=True)
    with open(RUTA, "wb") as archivo:
        archivo.write(clave.private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption(),
        ))
    os.chmod(RUTA, 0o600)
    return clave


CLAVE_PRIVADA = _cargar_o_crear()
CLAVE_PUBLICA = CLAVE_PRIVADA.public_key()


def jwks():
    jwk = json.loads(RSAAlgorithm.to_jwk(CLAVE_PUBLICA))
    jwk.update({"kid": KID, "use": "sig", "alg": "RS256"})
    return {"keys": [jwk]}


def emitir_token(usuario, carrera_id, roles, vence=None):
    ahora = datetime.now(timezone.utc)
    datos = {
        "sub": str(usuario.id),
        "correo": usuario.correo,
        "nombre": usuario.nombre,
        "carrera_id": carrera_id,
        "roles": roles,
        "iss": EMISOR,
        "aud": AUDIENCIA,
        "iat": ahora,
        "exp": vence or ahora + timedelta(minutes=MINUTOS),
    }
    return jwt.encode(datos, CLAVE_PRIVADA, algorithm="RS256", headers={"kid": KID})


def emitir_desafio(usuario):
    ahora = datetime.now(timezone.utc)
    datos = {"sub": str(usuario.id), "iss": EMISOR, "aud": AUDIENCIA_DESAFIO, "iat": ahora,
             "exp": ahora + timedelta(minutes=MINUTOS_DESAFIO)}
    return jwt.encode(datos, CLAVE_PRIVADA, algorithm="RS256", headers={"kid": KID})


def leer_desafio(desafio):
    return jwt.decode(desafio, CLAVE_PUBLICA, algorithms=["RS256"], audience=AUDIENCIA_DESAFIO, issuer=EMISOR)


def leer_token(token):
    return jwt.decode(token, CLAVE_PUBLICA, algorithms=["RS256"], audience=AUDIENCIA, issuer=EMISOR)
