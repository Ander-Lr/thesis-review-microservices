import difflib
import hashlib
import json
import os
import re

from sqlalchemy import func
from sqlalchemy.orm import Session

from config import cifrado
from config.eventos import crear_evento
from models.version import Bloqueo, EventoProcesado, Outbox, Version


def actor_de(usuario):
    return {"id": int(usuario["sub"]), "nombre": usuario["nombre"]}


def guardar_evento(db: Session, tipo, trabajo_id, actor, datos, correlacion=None):
    evento = crear_evento(tipo, trabajo_id, actor, datos, correlacion)
    db.add(Outbox(id=evento["id"], tipo=tipo, contenido=json.dumps(evento)))


def marcar_procesado(db: Session, evento_id):
    if db.get(EventoProcesado, evento_id):
        return False
    db.add(EventoProcesado(id=evento_id))
    return True


def esta_bloqueado(db: Session, trabajo_id):
    bloqueo = db.get(Bloqueo, trabajo_id)
    return bloqueo is not None and bloqueo.bloqueado


def fijar_bloqueo(db: Session, trabajo_id, bloqueado, motivo):
    bloqueo = db.get(Bloqueo, trabajo_id) or Bloqueo(trabajo_id=trabajo_id)
    bloqueo.bloqueado = bloqueado
    bloqueo.motivo = motivo
    db.add(bloqueo)


def nombre_seguro(nombre):
    base = os.path.basename(nombre or "archivo")
    return re.sub(r"[^\w.\- ]", "_", base)[:200]


def ruta_pdf(version: Version):
    return f"{version.trabajo_id}/v{version.numero}_{version.sha256[:12]}.pdf.enc"


def ruta_figura(version: Version, numero: int):
    return f"{version.trabajo_id}/v{version.numero}_{version.sha256[:12]}_figura{numero}.png.enc"


# La huella de la imagen entra en la comparación para notar cuando cambió la figura y no su título
def _texto_comparable(bloque):
    return f"{bloque['texto']} [imagen {bloque['huella'][:6]}]" if bloque.get("huella") else bloque["texto"]


def listar(db: Session, trabajo_id):
    return db.query(Version).filter(Version.trabajo_id == trabajo_id).order_by(Version.numero.desc()).all()


def registrar(db: Session, usuario, trabajo, nombre, contenido, formato, nota, parametros, correlacion):
    huella = hashlib.sha256(contenido).hexdigest()
    numero = (db.query(func.max(Version.numero)).filter(Version.trabajo_id == trabajo["id"]).scalar() or 0) + 1
    extension = ".docx" if formato == "word" else ".zip"
    ruta = f"{trabajo['id']}/v{numero}_{huella[:12]}{extension}.enc"
    cifrado.guardar(ruta, contenido)

    version = Version(
        trabajo_id=trabajo["id"], carrera_id=trabajo["carrera_id"], numero=numero, formato=formato,
        nombre_original=nombre_seguro(nombre), ruta=ruta, tamano=len(contenido), sha256=huella,
        autor_id=int(usuario["sub"]), autor_nombre=usuario["nombre"], nota_cambios=nota,
        paginas_min=parametros["paginas_min"], paginas_max=parametros["paginas_max"],
        umbral_similitud=parametros["umbral_similitud"],
    )
    db.add(version)
    db.flush()
    guardar_evento(db, "version.cargada", trabajo["id"], actor_de(usuario),
                   {"version_id": version.id, "numero": numero, "formato": formato, "sha256": huella}, correlacion)
    db.commit()
    db.refresh(version)
    return version


def verificar_integridad(version: Version):
    actual = hashlib.sha256(cifrado.leer(version.ruta)).hexdigest()
    return {"version_id": version.id, "sha256_registrado": version.sha256, "sha256_actual": actual, "integro": actual == version.sha256}


# Compara parrafo por parrafo y dentro de los parrafos cambiados palabra por palabra
def comparar(anterior: Version, nueva: Version):
    a = [_texto_comparable(p) for p in json.loads(anterior.texto)]
    b = [_texto_comparable(p) for p in json.loads(nueva.texto)]
    cambios = []
    for operacion, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if operacion == "equal":
            cambios += [{"tipo": "igual", "texto": t} for t in a[i1:i2]]
        elif operacion == "replace" and (i2 - i1) == (j2 - j1):
            for viejo, nuevo in zip(a[i1:i2], b[j1:j2]):
                cambios.append({"tipo": "modificado", "partes": _diferencia_palabras(viejo, nuevo)})
        else:
            cambios += [{"tipo": "eliminado", "texto": t} for t in a[i1:i2]]
            cambios += [{"tipo": "insertado", "texto": t} for t in b[j1:j2]]
    resumen = {tipo: sum(1 for c in cambios if c["tipo"] == tipo) for tipo in ("insertado", "eliminado", "modificado")}
    return {"anterior": anterior.numero, "nueva": nueva.numero, "resumen": resumen, "cambios": cambios}


def _diferencia_palabras(viejo, nuevo):
    a, b = viejo.split(), nuevo.split()
    partes = []
    for operacion, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if operacion == "equal":
            partes.append({"tipo": "igual", "texto": " ".join(a[i1:i2])})
        else:
            if i2 > i1:
                partes.append({"tipo": "eliminado", "texto": " ".join(a[i1:i2])})
            if j2 > j1:
                partes.append({"tipo": "insertado", "texto": " ".join(b[j1:j2])})
    return partes


# Paso de la Saga de version final que corresponde a este servicio
def motivo_rechazo_final(version: Version | None):
    if version is None:
        return "La versión indicada no existe"
    if version.estado_pdf != "listo":
        return "La versión no tiene PDF generado"
    if version.similitud is None:
        return "Falta registrar el porcentaje de similitud"
    if version.similitud > version.umbral_similitud:
        return f"La similitud de {version.similitud}% supera el umbral de {version.umbral_similitud}%"
    return None
