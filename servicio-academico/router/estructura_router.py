from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from config.database import obtener_db
from config.seguridad import requiere_roles, usuario_actual
from controllers import estructura_controller as ctrl
from models.estructura import Carrera, Departamento, Periodo, Sede
from schemas.estructura import (CarreraEntrada, CarreraSalida, DepartamentoEntrada, DepartamentoSalida,
                                Parametros, PeriodoEntrada, PeriodoSalida, SedeEntrada, SedeSalida)

router = APIRouter(tags=["estructura academica"])
solo_admin = requiere_roles("administrador")


@router.get("/sedes", response_model=list[SedeSalida])
def listar_sedes(usuario=Depends(usuario_actual), db: Session = Depends(obtener_db)):
    return ctrl.listar(db, Sede)


@router.post("/sedes", response_model=SedeSalida, status_code=201)
def crear_sede(datos: SedeEntrada, usuario=Depends(solo_admin), db: Session = Depends(obtener_db)):
    return ctrl.crear(db, Sede, datos.model_dump())


@router.get("/departamentos", response_model=list[DepartamentoSalida])
def listar_departamentos(sede_id: int | None = None, usuario=Depends(usuario_actual), db: Session = Depends(obtener_db)):
    return ctrl.listar(db, Departamento, sede_id=sede_id)


@router.post("/departamentos", response_model=DepartamentoSalida, status_code=201)
def crear_departamento(datos: DepartamentoEntrada, usuario=Depends(solo_admin), db: Session = Depends(obtener_db)):
    if db.get(Sede, datos.sede_id) is None:
        raise HTTPException(status_code=404, detail="Sede no encontrada")
    return ctrl.crear(db, Departamento, datos.model_dump())


@router.get("/carreras", response_model=list[CarreraSalida])
def listar_carreras(departamento_id: int | None = None, usuario=Depends(usuario_actual), db: Session = Depends(obtener_db)):
    return ctrl.listar(db, Carrera, departamento_id=departamento_id)


@router.get("/carreras/{carrera_id}", response_model=CarreraSalida)
def obtener_carrera(carrera_id: int, usuario=Depends(usuario_actual), db: Session = Depends(obtener_db)):
    carrera = db.get(Carrera, carrera_id)
    if carrera is None:
        raise HTTPException(status_code=404, detail="Carrera no encontrada")
    return carrera


@router.post("/carreras", response_model=CarreraSalida, status_code=201)
def crear_carrera(datos: CarreraEntrada, usuario=Depends(solo_admin), db: Session = Depends(obtener_db)):
    if db.get(Departamento, datos.departamento_id) is None:
        raise HTTPException(status_code=404, detail="Departamento no encontrado")
    return ctrl.crear(db, Carrera, datos.model_dump())


@router.put("/carreras/{carrera_id}/parametros", response_model=CarreraSalida)
def parametrizar(carrera_id: int, datos: Parametros, usuario=Depends(solo_admin), db: Session = Depends(obtener_db)):
    carrera = db.get(Carrera, carrera_id)
    if carrera is None:
        raise HTTPException(status_code=404, detail="Carrera no encontrada")
    return ctrl.actualizar(db, carrera, datos.model_dump())


@router.get("/periodos", response_model=list[PeriodoSalida])
def listar_periodos(usuario=Depends(usuario_actual), db: Session = Depends(obtener_db)):
    return ctrl.listar(db, Periodo)


@router.post("/periodos", response_model=PeriodoSalida, status_code=201)
def crear_periodo(datos: PeriodoEntrada, usuario=Depends(solo_admin), db: Session = Depends(obtener_db)):
    if datos.inicio >= datos.fin:
        raise HTTPException(status_code=400, detail="La fecha de inicio debe ser anterior al fin")
    return ctrl.crear(db, Periodo, datos.model_dump())
