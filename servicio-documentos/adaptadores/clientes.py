# Adaptadores para hablar con otros microservicios por HTTP
import os

import httpx
from fastapi import HTTPException

from config.circuito import CircuitBreaker, ServicioNoDisponible

TRABAJOS_URL = os.getenv("TRABAJOS_URL", "http://localhost:3001")
ACADEMICO_URL = os.getenv("ACADEMICO_URL", "http://localhost:8002")
circuito_trabajos = CircuitBreaker("trabajos")
circuito_academico = CircuitBreaker("académico")

# Valores de la Guia metodologica si el servicio academico no responde
PARAMETROS_POR_DEFECTO = {"paginas_min": 60, "paginas_max": 120, "umbral_similitud": 10.0}


class RespuestaNegocio(Exception):
    def __init__(self, status, mensaje):
        super().__init__(mensaje)
        self.status = status


def _cabeceras(usuario):
    return {"Authorization": f"Bearer {usuario['token']}"}


def participantes(trabajo_id, usuario):
    def llamar():
        r = httpx.get(f"{TRABAJOS_URL}/api/trabajos/{trabajo_id}/participantes", headers=_cabeceras(usuario), timeout=3)
        if r.status_code in (403, 404):
            return RespuestaNegocio(r.status_code, r.json().get("mensaje", "Sin acceso al trabajo"))
        r.raise_for_status()
        return r.json()
    try:
        resultado = circuito_trabajos.ejecutar(llamar)
    except ServicioNoDisponible as error:
        raise HTTPException(status_code=503, detail=str(error))
    if isinstance(resultado, RespuestaNegocio):
        raise HTTPException(status_code=resultado.status, detail=str(resultado))
    return resultado


# El servicio academico no es esencial para cargar una version
# Si falla se usan los valores por defecto y la carga continua
def parametros_carrera(carrera_id, usuario):
    def llamar():
        r = httpx.get(f"{ACADEMICO_URL}/api/carreras/{carrera_id}", headers=_cabeceras(usuario), timeout=3)
        r.raise_for_status()
        return r.json()
    try:
        carrera = circuito_academico.ejecutar(llamar)
        return {clave: carrera[clave] for clave in PARAMETROS_POR_DEFECTO}
    except ServicioNoDisponible:
        print("Servicio académico no disponible, se usan parámetros por defecto")
        return dict(PARAMETROS_POR_DEFECTO)
