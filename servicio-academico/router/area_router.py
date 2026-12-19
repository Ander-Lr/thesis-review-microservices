from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from config.database import obtener_db
from config.seguridad import requiere_roles, usuario_actual
from controllers import area_controller as ctrl
from models.area import Area, Asignatura, PerfilDocente
from schemas.area import AreaDeMateria, AreaSalida, AreasEntrada, CargaSalida, PerfilSalida, Sugerencia

router = APIRouter(tags=["areas de conocimiento"])


@router.get("/areas", response_model=list[AreaSalida])
def listar_areas(usuario=Depends(usuario_actual), db: Session = Depends(obtener_db)):
    return db.query(Area).order_by(Area.nombre).all()


# Propone el área a partir de las palabras del tema; el director siempre decide
@router.get("/areas/sugerencia", response_model=list[Sugerencia])
def sugerir_area(titulo: str = Query(min_length=3, max_length=300), usuario=Depends(usuario_actual),
                 db: Session = Depends(obtener_db)):
    return ctrl.sugerir(db.query(Area).all(), titulo)


@router.get("/docentes/perfiles", response_model=list[PerfilSalida])
def listar_perfiles(area: str | None = Query(default=None, max_length=10), usuario=Depends(usuario_actual),
                    db: Session = Depends(obtener_db)):
    return ctrl.perfiles(db, area)


@router.put("/docentes/perfiles/{correo}/areas", response_model=PerfilSalida)
def cambiar_areas(correo: str, datos: AreasEntrada, usuario=Depends(requiere_roles("administrador")),
                  db: Session = Depends(obtener_db)):
    if db.get(PerfilDocente, correo) is None:
        raise HTTPException(status_code=404, detail="Docente no encontrado")
    codigos = {a.codigo for a in db.query(Area)}
    if any(a.area not in codigos for a in datos.areas):
        raise HTTPException(status_code=400, detail="Alguna área no existe")
    ctrl.reemplazar_areas(db, correo, datos.areas)
    return next(p for p in ctrl.perfiles(db) if p["correo"] == correo)


@router.get("/carga-docente", response_model=list[CargaSalida])
def listar_carga(usuario=Depends(usuario_actual), db: Session = Depends(obtener_db)):
    return ctrl.carga(db)


# El administrador corrige el área de una materia; cambia a la vez la afinidad de quien la dicta
@router.put("/asignaturas/{codigo}/area", response_model=list[CargaSalida])
def cambiar_area_materia(codigo: str, datos: AreaDeMateria, usuario=Depends(requiere_roles("administrador")),
                         db: Session = Depends(obtener_db)):
    materia = db.get(Asignatura, codigo)
    if materia is None:
        raise HTTPException(status_code=404, detail="Materia no encontrada")
    if datos.area and db.get(Area, datos.area) is None:
        raise HTTPException(status_code=400, detail="El área no existe")
    materia.area = datos.area
    db.commit()
    return [c for c in ctrl.carga(db) if c["codigo"] == codigo]
