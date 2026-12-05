import json
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator


class VersionSalida(BaseModel):
    id: int
    trabajo_id: int
    numero: int
    formato: str
    nombre_original: str
    tamano: int
    sha256: str
    autor_nombre: str
    nota_cambios: str
    fecha: datetime
    estado_pdf: str
    errores: list[str]
    paginas: int | None
    prerevision: dict
    similitud: float | None
    umbral_similitud: float
    final: bool
    model_config = ConfigDict(from_attributes=True)

    @field_validator("errores", "prerevision", mode="before")
    @classmethod
    def leer_json(cls, valor):
        return json.loads(valor) if isinstance(valor, str) else valor


class SimilitudEntrada(BaseModel):
    porcentaje: float = Field(ge=0, le=100)


class ReaperturaEntrada(BaseModel):
    motivo: str = Field(min_length=5, max_length=500)
