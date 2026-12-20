from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class AreaSalida(BaseModel):
    codigo: str
    nombre: str
    campo_cine: str
    codigo_unesco: str | None
    descripcion: str
    model_config = ConfigDict(from_attributes=True)


class Sugerencia(BaseModel):
    codigo: str
    nombre: str
    coincidencias: list[str]


class TituloSalida(BaseModel):
    titulo: str
    nivel: str
    campo: str | None
    model_config = ConfigDict(from_attributes=True)


class AreaDocente(BaseModel):
    area: str
    nombre: str
    prioridad: int


class MateriaDocente(BaseModel):
    nrc: str
    codigo: str
    nombre: str
    pao: int
    horas: int | None
    area: str | None
    area_nombre: str | None


class PerfilSalida(BaseModel):
    correo: str
    nombre: str
    titulos: list[TituloSalida]
    areas: list[AreaDocente]
    # Materias que dicta en el periodo vigente y estudiantes de titulación que tutoriza
    materias: list[MateriaDocente]
    horas_semanales: int
    estudiantes_uic: int


class CargaSalida(MateriaDocente):
    docente: str
    correo: str


class AreaDeMateria(BaseModel):
    area: str | None = Field(default=None, max_length=10)


class AreaAsignada(BaseModel):
    area: str = Field(min_length=1, max_length=10)
    prioridad: Literal[1, 2]


class AreasEntrada(BaseModel):
    areas: list[AreaAsignada] = Field(min_length=1, max_length=4)

    @model_validator(mode="after")
    def una_principal(self):
        if sum(1 for a in self.areas if a.prioridad == 1) != 1:
            raise ValueError("Marque exactamente un área principal")
        if len({a.area for a in self.areas}) != len(self.areas):
            raise ValueError("Hay áreas repetidas")
        return self
