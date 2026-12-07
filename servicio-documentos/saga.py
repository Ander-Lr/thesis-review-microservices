# Participacion de este servicio en la Saga de version final por coreografia
# 1 revision emite dictamen aprobado
# 2 trabajos pasa a version_final y publica trabajo.estado_cambiado
# 3 documentos verifica la similitud y marca la version como final
# 4 si no cumple publica version.final_rechazada y trabajos compensa volviendo a en_desarrollo
from config.database import SessionLocal
from controllers import version_controller as ctrl
from models.version import Version

SISTEMA = {"id": None, "nombre": "Servicio de documentos"}


def manejar(evento):
    datos = evento.get("datos", {})
    if evento.get("tipo") != "trabajo.estado_cambiado":
        return
    with SessionLocal() as db:
        if not ctrl.marcar_procesado(db, evento["id"]):
            return
        trabajo_id = evento["trabajo_id"]
        if datos.get("hacia") == "version_final":
            version = db.get(Version, datos.get("version_id")) if datos.get("version_id") else None
            motivo = ctrl.motivo_rechazo_final(version)
            if motivo is None:
                version.final = True
                ctrl.fijar_bloqueo(db, trabajo_id, True, "Versión final aprobada")
                ctrl.guardar_evento(db, "version.final_marcada", trabajo_id, SISTEMA,
                                    {"version_id": version.id, "numero": version.numero}, evento.get("correlacion_id"))
                print(f"Versión {version.numero} del trabajo {trabajo_id} marcada como final")
            else:
                ctrl.guardar_evento(db, "version.final_rechazada", trabajo_id, SISTEMA,
                                    {"version_id": datos.get("version_id"), "motivo": motivo}, evento.get("correlacion_id"))
                print(f"Versión final rechazada para el trabajo {trabajo_id} {motivo}")
        elif datos.get("hacia") == "en_desarrollo" and ctrl.esta_bloqueado(db, trabajo_id):
            # Si el oponente devuelve el trabajo se habilitan de nuevo las cargas
            ctrl.fijar_bloqueo(db, trabajo_id, False, "Devuelto para correcciones")
        db.commit()
