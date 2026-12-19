# Prueba de punta a punta del flujo de revision a traves del API Gateway
# Uso   python pruebas/flujo_completo.py
# Requiere el sistema levantado con docker compose y los archivos de la carpeta ejemplos
import base64
import hashlib
import hmac
import json
import os
import struct
import sys
import time
import urllib.error
import urllib.request
import uuid

GATEWAY = os.getenv("GATEWAY", "http://localhost:8080/api")
EJEMPLOS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "ejemplos")
fallos = 0


def llamar(metodo, ruta, token=None, datos=None, archivo=None):
    cabeceras = {}
    cuerpo = None
    if token:
        cabeceras["Authorization"] = f"Bearer {token}"
    if archivo:
        limite = uuid.uuid4().hex
        nombre, contenido = archivo
        cuerpo = (f"--{limite}\r\nContent-Disposition: form-data; name=\"archivo\"; filename=\"{nombre}\"\r\n"
                  f"Content-Type: application/octet-stream\r\n\r\n").encode() + contenido + \
                 (f"\r\n--{limite}\r\nContent-Disposition: form-data; name=\"nota_cambios\"\r\n\r\nAvance\r\n--{limite}--\r\n").encode()
        cabeceras["Content-Type"] = f"multipart/form-data; boundary={limite}"
    elif datos is not None:
        cuerpo = json.dumps(datos).encode()
        cabeceras["Content-Type"] = "application/json"
    solicitud = urllib.request.Request(GATEWAY + ruta, data=cuerpo, headers=cabeceras, method=metodo)
    try:
        with urllib.request.urlopen(solicitud, timeout=60) as r:
            texto = r.read()
            es_json = r.headers.get_content_type() == "application/json"
            return r.status, (json.loads(texto) if texto and es_json else texto)
    except urllib.error.HTTPError as error:
        texto = error.read()
        try:
            return error.code, json.loads(texto)
        except ValueError:
            return error.code, texto


def comprobar(descripcion, condicion, detalle=""):
    global fallos
    print(("OK    " if condicion else "FALLO ") + descripcion + ("" if condicion else f"  {detalle}"))
    if not condicion:
        fallos += 1


# Secreto TOTP de cada cuenta de personal y último paso usado, porque un código no se puede reutilizar
secretos = {}
ultimo_paso = {}


def codigo_totp(correo):
    actual = int(time.time() // 30)
    paso = max(actual - 1, ultimo_paso.get(correo, -1) + 1)
    if paso > actual + 1:
        time.sleep(30 - time.time() % 30 + 1)
        return codigo_totp(correo)
    ultimo_paso[correo] = paso
    resumen = hmac.new(base64.b32decode(secretos[correo]), struct.pack(">Q", paso), hashlib.sha1).digest()
    inicio = resumen[-1] & 0x0F
    return str((struct.unpack(">I", resumen[inicio:inicio + 4])[0] & 0x7FFFFFFF) % 1000000).zfill(6)


def sesion(correo, carrera_id):
    _, r = llamar("POST", "/auth/login", datos={"correo": correo, "clave": "Espe2026"})
    if r.get("requiere_segundo_factor"):
        _, r = llamar("POST", "/auth/login/segundo-factor", datos={"desafio": r["desafio"], "codigo": codigo_totp(correo)})
    elif r.get("debe_activar_segundo_factor"):
        _, config = llamar("POST", "/auth/segundo-factor/configurar", r["token"])
        secretos[correo] = config["secreto"]
        llamar("POST", "/auth/segundo-factor/activar", r["token"], {"codigo": codigo_totp(correo)})
    _, r = llamar("POST", "/auth/contexto", r["token"], {"carrera_id": carrera_id})
    return r["token"]


def esperar(condicion, segundos=60):
    limite = time.time() + segundos
    while time.time() < limite:
        valor = condicion()
        if valor:
            return valor
        time.sleep(1)
    return None


def leer(nombre):
    with open(os.path.join(EJEMPLOS, nombre), "rb") as archivo:
        return archivo.read()


def estado_trabajo(token, trabajo_id):
    return llamar("GET", f"/trabajos/{trabajo_id}", token)[1]["estado"]


def version(token, version_id):
    return llamar("GET", f"/documentos/versiones/{version_id}", token)[1]


def cargar(token, trabajo_id, nombre, archivo):
    return llamar("POST", f"/documentos/trabajos/{trabajo_id}/versiones", token, archivo=(nombre, leer(archivo)))


def aprobar(token, trabajo_id, version_id, numero):
    return llamar("POST", "/revisiones/dictamenes", token, {
        "trabajo_id": trabajo_id, "version_id": version_id, "version_numero": numero,
        "resultado": "aprobado", "comentario": "Aprobado",
        "lista_verificacion": {"formato": True, "citacion": True, "etica": True}})


print("Seguridad")
codigo, _ = llamar("GET", "/trabajos")
comprobar("Sin token el gateway responde 401", codigo == 401)
codigo, _ = llamar("POST", "/auth/login", datos={"correo": "rmora@espe.edu.ec", "clave": "Espe2026"})
comprobar("Docente sin segundo factor es rechazado", codigo == 401)

director = sesion("dsalazar@espe.edu.ec", 1)
tutor = sesion("cvega@espe.edu.ec", 1)
oponente = sesion("rmora@espe.edu.ec", 1)
estudiante = sesion("atorres@espe.edu.ec", 1)
companero = sesion("lparedes@espe.edu.ec", 1)
_, estudiantes = llamar("GET", "/usuarios?tipo=estudiante", director)
_, docentes = llamar("GET", "/usuarios?tipo=docente", director)
id_de = {p["correo"]: p["id"] for p in estudiantes + docentes}

print("Trabajo y asignaciones")
codigo, trabajo = llamar("POST", "/trabajos", director, {
    "titulo": "Sistema de revisión de tesis con microservicios", "periodo": "2026 II",
    "area": "SOF",
    "estudiantes": [id_de["atorres@espe.edu.ec"], id_de["lparedes@espe.edu.ec"]]})
comprobar("El director crea el trabajo", codigo == 201, trabajo)
tid = trabajo["id"]
codigo, _ = llamar("POST", "/trabajos", estudiante, {"titulo": "Trabajo creado por un estudiante", "periodo": "2026 II", "area": "SOF", "estudiantes": [1]})
comprobar("Un estudiante no puede crear trabajos", codigo == 403)
llamar("POST", f"/trabajos/{tid}/asignaciones", director, {"rol": "tutor", "docente_id": id_de["cvega@espe.edu.ec"]})
codigo, _ = llamar("POST", f"/trabajos/{tid}/asignaciones", director, {"rol": "oponente", "docente_id": id_de["rmora@espe.edu.ec"]})
comprobar("Se asignan tutor y oponente", codigo == 201)
codigo, _ = llamar("POST", f"/trabajos/{tid}/transiciones", estudiante, {"hacia": "en_desarrollo"})
comprobar("El estudiante no puede cambiar el estado", codigo in (403, 409))
codigo, _ = llamar("POST", f"/trabajos/{tid}/transiciones", tutor, {"hacia": "en_desarrollo"})
comprobar("El tutor inicia el desarrollo", codigo == 200)

print("Documentos")
for archivo, descripcion in [("rechazo_con_macro.docx", "un Word con macros"),
                             ("rechazo_eicar.docx", "un archivo con la firma EICAR"),
                             ("rechazo_latex_peligroso.zip", "un LaTeX con write18")]:
    codigo, r = cargar(estudiante, tid, archivo, archivo)
    comprobar(f"Se rechaza {descripcion}", codigo == 422, r)
codigo, v1 = cargar(estudiante, tid, "tesis_v1.docx", "tesis_v1.docx")
comprobar("Carga de la versión 1 confirmada al instante con 202", codigo == 202, v1)
listo = esperar(lambda: (lambda v: v if v["estado_pdf"] in ("listo", "error") else None)(version(estudiante, v1["id"])))
comprobar("El procesador genera el PDF", listo and listo["estado_pdf"] == "listo", listo)
comprobar("La prerevisión detecta menos de 60 páginas", listo and not listo["prerevision"]["cumple"])
comprobar("El trabajo pasa a revisión del tutor por evento", esperar(lambda: estado_trabajo(tutor, tid) == "en_revision_tutor", 15))
codigo, pdf = llamar("GET", f"/documentos/versiones/{v1['id']}/pdf", tutor)
comprobar("El tutor ve el PDF", codigo == 200 and pdf[:4] == b"%PDF")
codigo, _ = llamar("GET", f"/documentos/versiones/{v1['id']}/pdf", companero)
comprobar("El compañero de pareja también lo ve", codigo == 200)
_, integridad = llamar("GET", f"/documentos/versiones/{v1['id']}/integridad", tutor)
comprobar("La huella SHA256 coincide", integridad.get("integro") is True, integridad)

print("Revisión")
_, texto = llamar("GET", f"/documentos/versiones/{v1['id']}/texto", tutor)
fragmento = texto["parrafos"][3]["texto"][:60]
codigo, obs = llamar("POST", "/revisiones/observaciones", tutor, {
    "trabajo_id": tid, "version_id": v1["id"], "version_numero": 1,
    "ancla": {"tipo": "texto", "parrafo": 3, "texto": fragmento},
    "tipo": "metodologia", "severidad": "mayor", "descripcion": "Justifique la elección del método",
    "propuesta": {"original": fragmento, "sugerido": "Texto mejorado"}})
comprobar("El tutor crea una observación anclada al texto", codigo == 201, obs)
llamar("POST", "/revisiones/observaciones", oponente, {
    "trabajo_id": tid, "version_id": v1["id"], "version_numero": 1, "ancla": {"tipo": "pagina", "pagina": 2},
    "tipo": "contenido", "severidad": "menor", "descripcion": "Nota privada para el tutor", "visibilidad": "docentes"})
_, vistas = llamar("GET", f"/revisiones/observaciones?trabajo_id={tid}", estudiante)
comprobar("El estudiante no ve el canal privado de docentes", len(vistas) == 1, len(vistas))
codigo, _ = llamar("POST", f"/revisiones/observaciones/{obs['_id']}/respuestas", estudiante, {"texto": "Lo justifico en la siguiente versión"})
comprobar("El estudiante responde en el hilo", codigo == 201)
codigo, r = aprobar(tutor, tid, v1["id"], 1)
comprobar("No se aprueba con observaciones mayores abiertas", codigo == 409, r)
codigo, _ = llamar("POST", "/revisiones/dictamenes", tutor, {"trabajo_id": tid, "version_id": v1["id"], "version_numero": 1,
                                                          "resultado": "requiere_cambios", "comentario": "Atender observaciones"})
comprobar("El tutor emite dictamen requiere cambios", codigo == 201)
comprobar("El trabajo vuelve a desarrollo por evento", esperar(lambda: estado_trabajo(tutor, tid) == "en_desarrollo", 15))

codigo, v2 = cargar(estudiante, tid, "tesis_v2.docx", "tesis_v2.docx")
comprobar("Carga de la versión 2", codigo == 202, v2)
esperar(lambda: version(estudiante, v2["id"])["estado_pdf"] == "listo")
_, comparacion = llamar("GET", f"/documentos/versiones/{v1['id']}/comparar/{v2['id']}", tutor)
resumen = comparacion.get("resumen", {})
comprobar("La comparación encuentra inserciones y cambios", resumen.get("insertado", 0) > 0 and resumen.get("modificado", 0) > 0, resumen)
_, obs_actual = llamar("GET", f"/revisiones/observaciones?trabajo_id={tid}", estudiante)
comprobar("La observación se trasladó a la versión 2", obs_actual[0]["version_vigente"] == 2, obs_actual[0].get("version_vigente"))
codigo, _ = llamar("PATCH", f"/revisiones/observaciones/{obs['_id']}/estado", estudiante, {"estado": "atendida", "version_numero": 2})
comprobar("El estudiante marca atendida en la versión 2", codigo == 200)
codigo, _ = llamar("PATCH", f"/revisiones/observaciones/{obs['_id']}/estado", tutor, {"estado": "verificada"})
comprobar("El tutor verifica la observación", codigo == 200)

print("Saga de versión final")
llamar("PUT", f"/documentos/versiones/{v2['id']}/similitud", tutor, {"porcentaje": 15})
codigo, dictamen = aprobar(tutor, tid, v2["id"], 2)
comprobar("El tutor aprueba la versión 2", codigo == 201, dictamen)
comprobar("La Saga compensa por similitud alta y anula el dictamen",
          esperar(lambda: estado_trabajo(tutor, tid) == "en_desarrollo"
                  and llamar("GET", f"/revisiones/dictamenes?trabajo_id={tid}", tutor)[1][0]["estado"] == "anulado", 20))

codigo, v3 = cargar(estudiante, tid, "tesis_v3.docx", "tesis_v2.docx")
esperar(lambda: version(estudiante, v3["id"])["estado_pdf"] == "listo")
esperar(lambda: estado_trabajo(tutor, tid) == "en_revision_tutor", 15)
llamar("PUT", f"/documentos/versiones/{v3['id']}/similitud", tutor, {"porcentaje": 6})
aprobar(tutor, tid, v3["id"], 3)
comprobar("Con similitud de 6% la versión queda final", esperar(lambda: version(tutor, v3["id"])["final"], 20))
comprobar("El trabajo queda en versión final aprobada", estado_trabajo(tutor, tid) == "version_final")
codigo, _ = cargar(estudiante, tid, "otra.docx", "tesis_v2.docx")
comprobar("No se aceptan cargas después de la versión final", codigo == 409)

print("Notificaciones y auditoría")
_, avisos = llamar("GET", "/notificaciones", estudiante)
comprobar("El estudiante recibió avisos", avisos["no_leidas"] > 0, avisos)
_, bitacora = llamar("GET", f"/auditoria?trabajo_id={tid}", director)
comprobar("La auditoría registró los eventos del trabajo", len(bitacora) > 10, len(bitacora))
_, cadena = llamar("GET", "/auditoria/verificacion", sesion("admin@espe.edu.ec", None))
comprobar("La cadena de hashes de la bitácora está íntegra", cadena.get("integra") is True, cadena)

print()
print("Todas las pruebas pasaron" if fallos == 0 else f"{fallos} pruebas fallaron")
sys.exit(1 if fallos else 0)
