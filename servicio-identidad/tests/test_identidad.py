import os

os.environ["DATABASE_URL"] = "sqlite:///./prueba_identidad.db"
os.environ["RUTA_CLAVE_PRIVADA"] = "./prueba_claves/privada.pem"

from fastapi.testclient import TestClient  # noqa
from main import app  # noqa


def test_login_estudiante_y_contexto():
    with TestClient(app) as cliente:
        r = cliente.post("/api/auth/login", json={"correo": "atorres@espe.edu.ec", "clave": "Espe2026"})
        assert r.status_code == 200
        sesion = r.json()
        assert sesion["contextos"][0]["roles"] == ["estudiante"]
        r = cliente.post("/api/auth/contexto", json={"carrera_id": 1},
                         headers={"Authorization": "Bearer " + sesion["token"]})
        assert r.status_code == 200


def test_docente_exige_segundo_factor():
    with TestClient(app) as cliente:
        r = cliente.post("/api/auth/login", json={"correo": "rmora@espe.edu.ec", "clave": "Espe2026"})
        assert r.status_code == 401
        r = cliente.post("/api/auth/login", json={"correo": "rmora@espe.edu.ec", "clave": "Espe2026", "codigo_otp": "123456"})
        assert r.status_code == 200


def test_no_entrega_contexto_ajeno():
    with TestClient(app) as cliente:
        sesion = cliente.post("/api/auth/login", json={"correo": "atorres@espe.edu.ec", "clave": "Espe2026"}).json()
        r = cliente.post("/api/auth/contexto", json={"carrera_id": 2},
                         headers={"Authorization": "Bearer " + sesion["token"]})
        assert r.status_code == 403


def test_token_alterado_es_rechazado():
    with TestClient(app) as cliente:
        sesion = cliente.post("/api/auth/login", json={"correo": "atorres@espe.edu.ec", "clave": "Espe2026"}).json()
        r = cliente.get("/api/auth/yo", headers={"Authorization": "Bearer " + sesion["token"][:-4] + "AAAA"})
        assert r.status_code == 401
