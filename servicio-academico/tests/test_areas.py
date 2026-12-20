import os

BASE = "./prueba_academico.db"
if os.path.exists(BASE):
    os.remove(BASE)
os.environ["DATABASE_URL"] = "sqlite:///" + BASE

from fastapi.testclient import TestClient  # noqa
from config.seguridad import usuario_actual  # noqa
from main import app  # noqa

ADMIN = {"sub": "1", "roles": ["administrador"], "carrera_id": None}
DIRECTOR = {"sub": "2", "roles": ["director_carrera", "docente"], "carrera_id": 2}


def cliente_como(usuario):
    app.dependency_overrides[usuario_actual] = lambda: usuario
    return TestClient(app)


def test_catalogo_y_perfiles_de_la_semilla():
    with cliente_como(DIRECTOR) as c:
        areas = {a["codigo"]: a for a in c.get("/api/areas").json()}
        assert set(areas) == {"SOF", "WEB", "DAT", "SEG", "RED", "GTI", "DEV"}
        assert areas["DAT"]["codigo_unesco"] == "1203.04" and areas["SEG"]["codigo_unesco"] is None
        perfiles = c.get("/api/docentes/perfiles").json()
        assert len(perfiles) == 9
        narvaez = next(p for p in perfiles if p["correo"].startswith("ggnarvaez@"))
        assert [(a["area"], a["prioridad"]) for a in narvaez["areas"]] == [("RED", 1), ("SEG", 2)]
        assert any("Ciberseguridad" in t["titulo"] for t in narvaez["titulos"])


def test_filtra_perfiles_por_area():
    with cliente_como(DIRECTOR) as c:
        seguridad = {p["correo"].split("@")[0] for p in c.get("/api/docentes/perfiles", params={"area": "SEG"}).json()}
        assert seguridad == {"kjchuquitarco", "ggnarvaez", "adnunez1"}


def test_sugiere_area_segun_el_tema():
    with cliente_como(DIRECTOR) as c:
        titulo = ("Desarrollo de un modelo basado en aprendizaje automático para la detección y mitigación "
                  "de tráfico de botnets en redes IoT")
        sugerencias = c.get("/api/areas/sugerencia", params={"titulo": titulo}).json()
        codigos = [s["codigo"] for s in sugerencias]
        assert set(codigos[:3]) >= {"SEG", "RED"} and "DAT" in codigos
        assert "botnets" in next(s for s in sugerencias if s["codigo"] == "SEG")["coincidencias"]
        assert c.get("/api/areas/sugerencia", params={"titulo": "Historia del arte colonial"}).json() == []


def test_solo_el_administrador_cambia_areas_y_con_una_principal():
    correo = "pfpuente@espe.edu.ec"
    with cliente_como(DIRECTOR) as c:
        assert c.put(f"/api/docentes/perfiles/{correo}/areas", json={"areas": [{"area": "SOF", "prioridad": 1}]}).status_code == 403
    with cliente_como(ADMIN) as c:
        malo = {"areas": [{"area": "SOF", "prioridad": 2}]}
        assert c.put(f"/api/docentes/perfiles/{correo}/areas", json=malo).status_code == 422
        inexistente = {"areas": [{"area": "XYZ", "prioridad": 1}]}
        assert c.put(f"/api/docentes/perfiles/{correo}/areas", json=inexistente).status_code == 400
        bueno = {"areas": [{"area": "SOF", "prioridad": 1}, {"area": "DEV", "prioridad": 2}]}
        r = c.put(f"/api/docentes/perfiles/{correo}/areas", json=bueno)
        assert r.status_code == 200 and [a["area"] for a in r.json()["areas"]] == ["SOF", "DEV"]


def test_carga_del_periodo_da_materias_y_tutorias():
    with cliente_como(DIRECTOR) as c:
        perfiles = {p["correo"].split("@")[0]: p for p in c.get("/api/docentes/perfiles").json()}
        assert {m["nombre"] for m in perfiles["adnunez1"]["materias"]} == {"Internetworking", "Seguridad informática"}
        assert perfiles["ggnarvaez"]["estudiantes_uic"] == 3 and perfiles["cacoronel"]["estudiantes_uic"] == 0
        assert {m["area"] for m in perfiles["cacoronel"]["materias"]} == {"DEV"}
        carga = c.get("/api/carga-docente").json()
        assert len(carga) == 18 and carga[0]["pao"] == 2


def test_solo_el_administrador_cambia_el_area_de_una_materia():
    with cliente_como(DIRECTOR) as c:
        assert c.put("/api/asignaturas/COMP-A0I11/area", json={"area": "DAT"}).status_code == 403
    with cliente_como(ADMIN) as c:
        assert c.put("/api/asignaturas/NO-EXISTE/area", json={"area": "DAT"}).status_code == 404
        assert c.put("/api/asignaturas/COMP-A0I11/area", json={"area": "XYZ"}).status_code == 400
        r = c.put("/api/asignaturas/COMP-A0I11/area", json={"area": "DAT"})
        assert r.status_code == 200 and r.json()[0]["area"] == "DAT"


def test_horas_y_retiro_de_cuentas_de_prueba_en_una_base_existente():
    from config.database import SessionLocal
    from models.area import CargaDocente, DocenteArea, PerfilDocente
    from semilla_areas import cargar_areas

    with cliente_como(DIRECTOR):
        pass
    with SessionLocal() as db:
        # Simula una base de antes: un perfil .demo y horas sin cargar
        db.add(PerfilDocente(correo="gnarvaez.demo@espe.edu.ec", nombre="Gabriel Gustavo Narváez Chiliguano"))
        db.flush()
        db.add(DocenteArea(correo="gnarvaez.demo@espe.edu.ec", area="RED", prioridad=1))
        db.query(CargaDocente).update({CargaDocente.horas: None})
        db.commit()
        cargar_areas(db)
        assert db.get(PerfilDocente, "gnarvaez.demo@espe.edu.ec") is None
    with cliente_como(DIRECTOR) as c:
        perfiles = {p["correo"].split("@")[0]: p for p in c.get("/api/docentes/perfiles").json()}
        assert perfiles["ggnarvaez"]["horas_semanales"] == 16
        assert perfiles["cacoronel"]["horas_semanales"] == 8
        assert all(f["horas"] for f in c.get("/api/carga-docente").json())
