from typing import Literal
from pydantic import BaseModel, ConfigDict, Field

ROLES = Literal["estudiante", "docente", "director_carrera", "director_departamento", "biblioteca", "administrador"]


class LoginEntrada(BaseModel):
    correo: str = Field(min_length=5, max_length=120)
    clave: str = Field(min_length=1, max_length=100)
    codigo_otp: str | None = Field(default=None, max_length=10)


class ContextoEntrada(BaseModel):
    carrera_id: int | None = None


class Contexto(BaseModel):
    carrera_id: int | None
    roles: list[str]


class UsuarioSalida(BaseModel):
    id: int
    correo: str
    nombre: str
    tipo: str
    model_config = ConfigDict(from_attributes=True)


class SesionSalida(BaseModel):
    token: str
    usuario: UsuarioSalida
    contextos: list[Contexto]


class RolEntrada(BaseModel):
    usuario_id: int
    rol: ROLES
    carrera_id: int | None = None
    periodo: str = Field(min_length=1, max_length=20)


class RolSalida(RolEntrada):
    id: int
    activo: bool
    model_config = ConfigDict(from_attributes=True)
