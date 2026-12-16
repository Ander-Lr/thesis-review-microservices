import os

from cryptography.fernet import Fernet

BASE = "./prueba_identidad.db"
if os.path.exists(BASE):
    os.remove(BASE)
os.environ["DATABASE_URL"] = "sqlite:///" + BASE
os.environ["RUTA_CLAVE_PRIVADA"] = "./prueba_claves/privada.pem"
os.environ.setdefault("CLAVE_CIFRADO", Fernet.generate_key().decode())

from fastapi.testclient import TestClient  # noqa
from adaptadores import proveedor_identidad, segundo_factor  # noqa
from main import app  # noqa

CLAVE = "Espe2026"


def login(cliente, correo):
    return cliente.post("/api/auth/login", json={"correo": correo, "clave": CLAVE})


def cabecera(token):
    return {"Authorization": "Bearer " + token}


def codigo_siguiente(secreto, desplazamiento=0):
    # Usa pasos distintos en cada llamada porque un código no se puede reutilizar
    return segundo_factor.codigo_para(secreto, segundo_factor.paso_actual() + desplazamiento)


def activar(cliente, token):
    secreto = cliente.post("/api/auth/segundo-factor/configurar", headers=cabecera(token)).json()["secreto"]
    r = cliente.post("/api/auth/segundo-factor/activar", json={"codigo": codigo_siguiente(secreto, -1)}, headers=cabecera(token))
    assert r.status_code == 200
    return secreto


def test_totp_coincide_con_el_vector_del_rfc_6238():
    secreto = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"  # "12345678901234567890" en base32
    assert segundo_factor.codigo_para(secreto, 1) == "287082"
    assert segundo_factor.verificar(secreto, "287082", None, ahora=59) == 1
    assert segundo_factor.verificar(secreto, "287082", 1, ahora=59) is None  # ya usado
    assert segundo_factor.verificar(secreto, "28708", None, ahora=59) is None


def test_login_estudiante_y_contexto():
    with TestClient(app) as cliente:
        sesion = login(cliente, "atorres@espe.edu.ec").json()
        assert sesion["contextos"][0]["roles"] == ["estudiante"]
        assert sesion["debe_activar_segundo_factor"] is False
        r = cliente.post("/api/auth/contexto", json={"carrera_id": 1}, headers=cabecera(sesion["token"]))
        assert r.status_code == 200


def test_docente_sin_segundo_factor_no_obtiene_roles():
    with TestClient(app) as cliente:
        sesion = login(cliente, "rmora@espe.edu.ec").json()
        assert sesion["debe_activar_segundo_factor"] is True
        r = cliente.post("/api/auth/contexto", json={"carrera_id": 1}, headers=cabecera(sesion["token"]))
        assert r.status_code == 403


def test_flujo_completo_de_segundo_factor():
    with TestClient(app) as cliente:
        token = login(cliente, "dsalazar@espe.edu.ec").json()["token"]
        secreto = activar(cliente, token)

        # Con el factor activo la contraseña sola ya no entrega sesión
        paso1 = login(cliente, "dsalazar@espe.edu.ec").json()
        assert paso1["requiere_segundo_factor"] is True and "token" not in paso1

        # El desafío no sirve como token de acceso
        assert cliente.get("/api/auth/yo", headers=cabecera(paso1["desafio"])).status_code == 401

        r = cliente.post("/api/auth/login/segundo-factor", json={"desafio": paso1["desafio"], "codigo": "000000"})
        assert r.status_code == 401
        codigo = codigo_siguiente(secreto)
        r = cliente.post("/api/auth/login/segundo-factor", json={"desafio": paso1["desafio"], "codigo": codigo})
        assert r.status_code == 200
        # Reusar el mismo código falla
        r2 = cliente.post("/api/auth/login/segundo-factor", json={"desafio": paso1["desafio"], "codigo": codigo})
        assert r2.status_code == 401

        sesion = r.json()
        assert sesion["debe_activar_segundo_factor"] is False
        r = cliente.post("/api/auth/contexto", json={"carrera_id": 1}, headers=cabecera(sesion["token"]))
        assert r.status_code == 200

        # Un rol que exige segundo factor no puede desactivarlo
        r = cliente.post("/api/auth/segundo-factor/desactivar", json={"codigo": codigo_siguiente(secreto, 1)},
                         headers=cabecera(sesion["token"]))
        assert r.status_code == 409


def test_estudiante_puede_activar_y_desactivar():
    with TestClient(app) as cliente:
        token = login(cliente, "lparedes@espe.edu.ec").json()["token"]
        secreto = activar(cliente, token)
        r = cliente.post("/api/auth/segundo-factor/desactivar", json={"codigo": "123"}, headers=cabecera(token))
        assert r.status_code == 422
        r = cliente.post("/api/auth/segundo-factor/desactivar", json={"codigo": codigo_siguiente(secreto)}, headers=cabecera(token))
        assert r.status_code == 200
        assert "token" in login(cliente, "lparedes@espe.edu.ec").json()


def test_administrador_reinicia_segundo_factor():
    with TestClient(app) as cliente:
        token_admin = login(cliente, "admin@espe.edu.ec").json()["token"]
        secreto = activar(cliente, token_admin)
        desafio = login(cliente, "admin@espe.edu.ec").json()["desafio"]
        sesion = cliente.post("/api/auth/login/segundo-factor", json={"desafio": desafio, "codigo": codigo_siguiente(secreto)}).json()
        token = cliente.post("/api/auth/contexto", json={"carrera_id": None}, headers=cabecera(sesion["token"])).json()["token"]

        id_docente = login(cliente, "cvega@espe.edu.ec").json()["usuario"]["id"]
        token_docente = login(cliente, "cvega@espe.edu.ec").json()["token"]
        activar(cliente, token_docente)
        assert cliente.delete(f"/api/usuarios/{id_docente}/segundo-factor", headers=cabecera(token_docente)).status_code == 403
        assert cliente.delete(f"/api/usuarios/{id_docente}/segundo-factor", headers=cabecera(token)).status_code == 200
        assert login(cliente, "cvega@espe.edu.ec").json()["debe_activar_segundo_factor"] is True


def test_bloqueo_por_codigos_incorrectos():
    with TestClient(app) as cliente:
        token = login(cliente, "biblioteca@espe.edu.ec").json()["token"]
        activar(cliente, token)
        desafio = login(cliente, "biblioteca@espe.edu.ec").json()["desafio"]
        for _ in range(proveedor_identidad.MAX_INTENTOS):
            cliente.post("/api/auth/login/segundo-factor", json={"desafio": desafio, "codigo": "000000"})
        r = login(cliente, "biblioteca@espe.edu.ec")
        assert r.status_code == 401 and "bloqueada" in r.json()["detail"]


def test_editar_perfil_renueva_token_con_el_nombre():
    with TestClient(app) as cliente:
        token = login(cliente, "atorres@espe.edu.ec").json()["token"]
        r = cliente.patch("/api/auth/perfil", json={"nombre": "Ana María Torres", "telefono": "+593 99 123 4567"}, headers=cabecera(token))
        assert r.status_code == 200
        assert r.json()["perfil"]["telefono"] == "+593 99 123 4567"
        assert cliente.get("/api/auth/yo", headers=cabecera(r.json()["token"])).json()["nombre"] == "Ana María Torres"
        assert cliente.patch("/api/auth/perfil", json={"telefono": "abc"}, headers=cabecera(token)).status_code == 422
        assert cliente.patch("/api/auth/perfil", json={"nombre": "A"}, headers=cabecera(token)).status_code == 422


def test_no_entrega_contexto_ajeno():
    with TestClient(app) as cliente:
        sesion = login(cliente, "atorres@espe.edu.ec").json()
        r = cliente.post("/api/auth/contexto", json={"carrera_id": 2}, headers=cabecera(sesion["token"]))
        assert r.status_code == 403


def test_token_alterado_es_rechazado():
    with TestClient(app) as cliente:
        sesion = login(cliente, "atorres@espe.edu.ec").json()
        r = cliente.get("/api/auth/yo", headers=cabecera(sesion["token"][:-4] + "AAAA"))
        assert r.status_code == 401
