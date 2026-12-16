from typing import Literal
from pydantic import BaseModel, ConfigDict, Field

ROLES = Literal["estudiante", "docente", "director_carrera", "director_departamento", "biblioteca", "administrador"]


CODIGO = Field(pattern=r"^\d{6}$", description="Código de 6 dígitos de la app autenticadora")


class LoginEntrada(BaseModel):
    correo: str = Field(min_length=5, max_length=120)
    clave: str = Field(min_length=1, max_length=100)


class SegundoPasoEntrada(BaseModel):
    desafio: str = Field(min_length=1, max_length=2000)
    codigo: str = CODIGO


class CodigoEntrada(BaseModel):
    codigo: str = CODIGO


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
    debe_activar_segundo_factor: bool


class DesafioSalida(BaseModel):
    requiere_segundo_factor: Literal[True]
    desafio: str


class ConfiguracionSegundoFactor(BaseModel):
    secreto: str
    uri: str
    qr: str


class PerfilEntrada(BaseModel):
    nombre: str | None = Field(default=None, min_length=3, max_length=120)
    # Vacío borra el teléfono
    telefono: str | None = Field(default=None, pattern=r"^(\+?[0-9 ]{7,20})?$")


class RolPerfil(BaseModel):
    rol: str
    carrera_id: int | None
    periodo: str
    model_config = ConfigDict(from_attributes=True)


class PerfilSalida(UsuarioSalida):
    telefono: str | None
    segundo_factor_activo: bool
    segundo_factor_obligatorio: bool
    roles: list[RolPerfil]


class RolEntrada(BaseModel):
    usuario_id: int
    rol: ROLES
    carrera_id: int | None = None
    periodo: str = Field(min_length=1, max_length=20)


class RolSalida(RolEntrada):
    id: int
    activo: bool
    model_config = ConfigDict(from_attributes=True)
