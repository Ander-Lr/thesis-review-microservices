from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class SedeEntrada(BaseModel):
    nombre: str = Field(min_length=2, max_length=80)


class SedeSalida(SedeEntrada):
    id: int
    model_config = ConfigDict(from_attributes=True)


class DepartamentoEntrada(BaseModel):
    nombre: str = Field(min_length=2, max_length=120)
    sede_id: int


class DepartamentoSalida(DepartamentoEntrada):
    id: int
    model_config = ConfigDict(from_attributes=True)


class Parametros(BaseModel):
    norma_citacion: Literal["APA 7", "IEEE"] = "APA 7"
    paginas_min: int = Field(default=60, ge=1, le=500)
    paginas_max: int = Field(default=120, ge=1, le=500)
    umbral_similitud: float = Field(default=10.0, ge=0, le=100)
    requiere_oponente: bool = True

    @model_validator(mode="after")
    def rango_paginas(self):
        if self.paginas_min > self.paginas_max:
            raise ValueError("El mínimo de páginas supera al máximo")
        return self


class CarreraEntrada(Parametros):
    nombre: str = Field(min_length=2, max_length=120)
    departamento_id: int
    nivel: Literal["tecnologia", "licenciatura", "ingenieria"]
    modalidad: Literal["presencial", "en linea", "dual"]


class CarreraSalida(CarreraEntrada):
    id: int
    model_config = ConfigDict(from_attributes=True)


class PeriodoEntrada(BaseModel):
    codigo: str = Field(min_length=2, max_length=20)
    inicio: date
    fin: date
    activo: bool = True


class PeriodoSalida(PeriodoEntrada):
    id: int
    model_config = ConfigDict(from_attributes=True)
