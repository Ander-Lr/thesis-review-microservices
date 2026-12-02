import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from config import claves

esquema = HTTPBearer(auto_error=False)


# Este servicio valida sus propios tokens con la clave pública local
def usuario_actual(credencial: HTTPAuthorizationCredentials | None = Depends(esquema)):
    if credencial is None:
        raise HTTPException(status_code=401, detail="Falta el token de acceso")
    try:
        return claves.leer_token(credencial.credentials)
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Token inválido o expirado")


def requiere_roles(*roles):
    def verificar(usuario=Depends(usuario_actual)):
        if not set(usuario.get("roles", [])) & set(roles):
            raise HTTPException(status_code=403, detail="No tiene permiso para esta acción")
        return usuario
    return verificar
