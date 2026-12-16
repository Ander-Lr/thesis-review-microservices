# Procesador de documentos
# Escucha version.cargada, genera el PDF y la prerevision en un proceso aislado
import json

from config import cifrado
from config.database import Base, SessionLocal, engine
from config.eventos import consumir
from controllers import version_controller as ctrl
from models.version import Version
from procesamiento.aislamiento import procesar_aislado

PROCESADOR = {"id": None, "nombre": "Procesador de documentos"}


def manejar(evento):
    if evento.get("tipo") != "version.cargada":
        return
    with SessionLocal() as db:
        version = db.get(Version, evento["datos"]["version_id"])
        if version is None or version.estado_pdf in ("listo", "error"):
            return
        version.estado_pdf = "procesando"
        db.commit()

        contenido = cifrado.leer(version.ruta)
        estado, resultado = procesar_aislado(version.formato, contenido, version.numero, version.sha256,
                                             version.paginas_min, version.paginas_max)
        if estado == "ok":
            cifrado.guardar(ctrl.ruta_pdf(version), resultado["pdf"])
            for numero, png in enumerate(resultado["figuras"], start=1):
                if png is not None:
                    cifrado.guardar(ctrl.ruta_figura(version, numero), png)
            version.paginas = resultado["paginas"]
            version.texto = json.dumps(resultado["parrafos"], ensure_ascii=False)
            version.prerevision = json.dumps(resultado["prerevision"], ensure_ascii=False)
            version.estado_pdf = "listo"
            ctrl.guardar_evento(db, "version.pdf_listo", version.trabajo_id, PROCESADOR,
                                {"version_id": version.id, "numero": version.numero, "paginas": version.paginas,
                                 "prerevision": resultado["prerevision"]}, evento.get("correlacion_id"))
            print(f"PDF de la versión {version.numero} del trabajo {version.trabajo_id} listo")
        else:
            version.estado_pdf = "error"
            version.errores = json.dumps(resultado, ensure_ascii=False)
            ctrl.guardar_evento(db, "version.pdf_error", version.trabajo_id, PROCESADOR,
                                {"version_id": version.id, "numero": version.numero, "errores": resultado},
                                evento.get("correlacion_id"))
            print(f"La versión {version.numero} del trabajo {version.trabajo_id} tiene errores")
        db.commit()


if __name__ == "__main__":
    Base.metadata.create_all(bind=engine)
    consumir("documentos.conversion", ["version.cargada"], manejar)
