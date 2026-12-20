from fastapi.testclient import TestClient

from config.seguridad import usuario_actual
from main import app


def test_santo_domingo_tiene_sus_tres_carreras_y_ti_sigue_siendo_la_carrera_2():
    app.dependency_overrides[usuario_actual] = lambda: {"sub": "1", "roles": ["administrador"], "carrera_id": None}
    with TestClient(app) as c:
        sedes = {s["nombre"]: s["id"] for s in c.get("/api/sedes").json()}
        deptos = {d["id"]: d for d in c.get("/api/departamentos").json()}
        carreras = c.get("/api/carreras").json()
    de_sd = sorted(x["nombre"] for x in carreras if deptos[x["departamento_id"]]["sede_id"] == sedes["Sede Santo Domingo"])
    assert de_sd == ["Ingeniería Agropecuaria", "Ingeniería en Biotecnología", "Tecnologías de la Información"]
    ti = next(x for x in carreras if x["id"] == 2)
    assert ti["nombre"] == "Tecnologías de la Información" and ti["modalidad"] == "presencial"
    assert deptos[ti["departamento_id"]]["nombre"] == "Ciencias de la Computación"


def test_corrige_una_base_creada_con_la_estructura_anterior():
    from config.database import SessionLocal
    from models.estructura import Carrera, Departamento, Sede
    from semilla import cargar_semilla

    with SessionLocal() as db:
        matriz = db.query(Sede).filter(Sede.nombre == "Matriz Sangolquí").one()
        comp_matriz = db.query(Departamento).filter(Departamento.sede_id == matriz.id).first()
        ti = db.get(Carrera, 2)
        ti.departamento_id, ti.modalidad = comp_matriz.id, "en linea"
        db.commit()
        cargar_semilla(db)
        cargar_semilla(db)
        ti = db.get(Carrera, 2)
        assert db.get(Departamento, ti.departamento_id).sede_id != matriz.id
        assert db.query(Carrera).filter(Carrera.nombre == "Ingeniería en Biotecnología").count() == 1
