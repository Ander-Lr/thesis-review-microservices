import os

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

# Cada servicio valida el token por su cuenta y no confia en la red interna
JWKS_URL = os.getenv("JWKS_URL", "http://localhost:8001/api/auth/jwks")
cliente_jwks = jwt.PyJWKClient(JWKS_URL, cache_keys=True, lifespan=600)
esquema = HTTPBearer(auto_error=False)


def usuario_actual(credencial: HTTPAuthorizationCredentials | None = Depends(esquema)):
    if credencial is None:
        raise HTTPException(status_code=401, detail="Falta el token de acceso")
    try:
        clave = cliente_jwks.get_signing_key_from_jwt(credencial.credentials)
        datos = jwt.decode(credencial.credentials, clave.key, algorithms=["RS256"],
                           audience="sistema-tesis", issuer="servicio-identidad")
    except jwt.PyJWKClientError:
        raise HTTPException(status_code=503, detail="No se pudo verificar el token")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Token inválido o expirado")
    datos["token"] = credencial.credentials
    return datos


def requiere_roles(*roles):
    def verificar(usuario=Depends(usuario_actual)):
        if not set(usuario.get("roles", [])) & set(roles):
            raise HTTPException(status_code=403, detail="No tiene permiso para esta acción")
        return usuario
    return verificar
