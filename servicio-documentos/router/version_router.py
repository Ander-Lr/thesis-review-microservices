import json

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import Response
from sqlalchemy.orm import Session

from adaptadores import clientes
from config import cifrado
from config.database import obtener_db
from config.seguridad import usuario_actual
from controllers import version_controller as ctrl
from models.version import Version
from procesamiento.validacion import MAX_BYTES, ArchivoRechazado, validar
from schemas.version import ReaperturaEntrada, SimilitudEntrada, VersionSalida

router = APIRouter(prefix="/documentos", tags=["documentos"])

CABECERAS_SEGURAS = {"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"}


def cargar_version(db: Session, version_id: int, usuario):
    version = db.get(Version, version_id)
    if version is None:
        raise HTTPException(status_code=404, detail="Versión no encontrada")
    # Verifica con el servicio de trabajos que el usuario participe en el trabajo
    trabajo = clientes.participantes(version.trabajo_id, usuario)
    return version, trabajo


@router.post("/trabajos/{trabajo_id}/versiones", response_model=VersionSalida, status_code=202)
async def cargar(trabajo_id: int, request: Request, archivo: UploadFile = File(...), nota_cambios: str = Form("", max_length=1000),
                 usuario=Depends(usuario_actual), db: Session = Depends(obtener_db)):
    trabajo = clientes.participantes(trabajo_id, usuario)
    if "estudiante" not in trabajo["mis_roles"]:
        raise HTTPException(status_code=403, detail="Solo los estudiantes del trabajo cargan versiones")
    if ctrl.esta_bloqueado(db, trabajo_id):
        raise HTTPException(status_code=409, detail="La versión final está aprobada y no se aceptan nuevas cargas")
    if trabajo["estado"] != "en_desarrollo":
        raise HTTPException(status_code=409, detail="Solo puede cargar versiones cuando el trabajo está en desarrollo")

    contenido = await archivo.read(MAX_BYTES + 1)
    try:
        formato = validar(archivo.filename or "", contenido)
    except ArchivoRechazado as error:
        raise HTTPException(status_code=422, detail=str(error))

    parametros = clientes.parametros_carrera(trabajo["carrera_id"], usuario)
    correlacion = request.headers.get("x-correlation-id")
    # Responde de inmediato y el PDF se genera en segundo plano
    return ctrl.registrar(db, usuario, trabajo, archivo.filename, contenido, formato, nota_cambios.strip(), parametros, correlacion)


@router.get("/trabajos/{trabajo_id}/versiones", response_model=list[VersionSalida])
def listar(trabajo_id: int, usuario=Depends(usuario_actual), db: Session = Depends(obtener_db)):
    clientes.participantes(trabajo_id, usuario)
    return ctrl.listar(db, trabajo_id)


@router.get("/versiones/{version_id}", response_model=VersionSalida)
def detalle(version_id: int, usuario=Depends(usuario_actual), db: Session = Depends(obtener_db)):
    version, _ = cargar_version(db, version_id, usuario)
    return version


@router.get("/versiones/{version_id}/pdf")
def ver_pdf(version_id: int, usuario=Depends(usuario_actual), db: Session = Depends(obtener_db)):
    version, _ = cargar_version(db, version_id, usuario)
    if version.estado_pdf != "listo":
        raise HTTPException(status_code=409, detail="El PDF todavía no está disponible")
    return Response(cifrado.leer(ctrl.ruta_pdf(version)), media_type="application/pdf",
                    headers={**CABECERAS_SEGURAS, "Content-Disposition": f'inline; filename="version_{version.numero}.pdf"'})


@router.get("/versiones/{version_id}/original")
def descargar_original(version_id: int, usuario=Depends(usuario_actual), db: Session = Depends(obtener_db)):
    version, _ = cargar_version(db, version_id, usuario)
    tipo = "application/vnd.openxmlformats-officedocument.wordprocessingml.document" if version.formato == "word" else "application/zip"
    return Response(cifrado.leer(version.ruta), media_type=tipo,
                    headers={**CABECERAS_SEGURAS, "Content-Disposition": f'attachment; filename="{version.nombre_original}"'})


@router.get("/versiones/{version_id}/texto")
def texto(version_id: int, usuario=Depends(usuario_actual), db: Session = Depends(obtener_db)):
    version, _ = cargar_version(db, version_id, usuario)
    return {"version_id": version.id, "numero": version.numero, "parrafos": json.loads(version.texto)}


@router.get("/versiones/{version_id}/figuras/{numero}")
def ver_figura(version_id: int, numero: int, usuario=Depends(usuario_actual), db: Session = Depends(obtener_db)):
    version, _ = cargar_version(db, version_id, usuario)
    figura = next((p for p in json.loads(version.texto) if p.get("figura") == numero), None)
    if figura is None or not figura.get("disponible"):
        raise HTTPException(status_code=404, detail="La figura no existe o su formato no se puede mostrar")
    return Response(cifrado.leer(ctrl.ruta_figura(version, numero)), media_type="image/png", headers=CABECERAS_SEGURAS)


@router.get("/versiones/{version_id}/comparar/{otra_id}")
def comparar(version_id: int, otra_id: int, usuario=Depends(usuario_actual), db: Session = Depends(obtener_db)):
    anterior, _ = cargar_version(db, version_id, usuario)
    nueva = db.get(Version, otra_id)
    if nueva is None or nueva.trabajo_id != anterior.trabajo_id:
        raise HTTPException(status_code=400, detail="Solo se comparan versiones del mismo trabajo")
    if anterior.estado_pdf != "listo" or nueva.estado_pdf != "listo":
        raise HTTPException(status_code=409, detail="Ambas versiones deben estar procesadas")
    return ctrl.comparar(anterior, nueva)


@router.get("/versiones/{version_id}/integridad")
def integridad(version_id: int, usuario=Depends(usuario_actual), db: Session = Depends(obtener_db)):
    version, _ = cargar_version(db, version_id, usuario)
    return ctrl.verificar_integridad(version)


@router.put("/versiones/{version_id}/similitud", response_model=VersionSalida)
def registrar_similitud(version_id: int, datos: SimilitudEntrada, request: Request,
                        usuario=Depends(usuario_actual), db: Session = Depends(obtener_db)):
    version, trabajo = cargar_version(db, version_id, usuario)
    if "tutor" not in trabajo["mis_roles"]:
        raise HTTPException(status_code=403, detail="Solo el tutor registra la similitud")
    version.similitud = datos.porcentaje
    excede = datos.porcentaje > version.umbral_similitud
    ctrl.guardar_evento(db, "similitud.registrada", version.trabajo_id, ctrl.actor_de(usuario),
                        {"version_id": version.id, "numero": version.numero, "porcentaje": datos.porcentaje,
                         "umbral": version.umbral_similitud, "excede": excede},
                        request.headers.get("x-correlation-id"))
    db.commit()
    db.refresh(version)
    return version


@router.post("/trabajos/{trabajo_id}/reapertura")
def reabrir(trabajo_id: int, datos: ReaperturaEntrada, request: Request,
            usuario=Depends(usuario_actual), db: Session = Depends(obtener_db)):
    trabajo = clientes.participantes(trabajo_id, usuario)
    if "director_carrera" not in trabajo["mis_roles"]:
        raise HTTPException(status_code=403, detail="Solo el director de carrera autoriza la reapertura")
    ctrl.fijar_bloqueo(db, trabajo_id, False, datos.motivo)
    ctrl.guardar_evento(db, "version.reapertura", trabajo_id, ctrl.actor_de(usuario), {"motivo": datos.motivo},
                        request.headers.get("x-correlation-id"))
    db.commit()
    return {"mensaje": "Cargas habilitadas nuevamente"}
