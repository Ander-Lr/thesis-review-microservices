from datetime import date

from models.estructura import Carrera, Departamento, Periodo, Sede

SANTO_DOMINGO = "Sede Santo Domingo"
VIDA_Y_AGRICULTURA = "Ciencias de la Vida y de la Agricultura"
COMPUTACION = "Ciencias de la Computación"
TI = "Tecnologías de la Información"


def cargar_semilla(db):
    if db.query(Sede).count() == 0:
        _crear(db)
    _ajustar_santo_domingo(db)


def _crear(db):
    matriz = Sede(nombre="Matriz Sangolquí")
    latacunga = Sede(nombre="Sede Latacunga")
    santo_domingo = Sede(nombre=SANTO_DOMINGO)
    db.add_all([matriz, latacunga, santo_domingo])
    db.flush()

    computacion = Departamento(nombre=COMPUTACION, sede_id=matriz.id)
    computacion_lat = Departamento(nombre=COMPUTACION, sede_id=latacunga.id)
    vida_sd = Departamento(nombre=VIDA_Y_AGRICULTURA, sede_id=santo_domingo.id)
    computacion_sd = Departamento(nombre=COMPUTACION, sede_id=santo_domingo.id)
    db.add_all([computacion, computacion_lat, vida_sd, computacion_sd])
    db.flush()

    # El orden importa: Tecnologías de la Información es la carrera 2 en todos los servicios
    db.add_all([
        Carrera(nombre="Ingeniería de Software", departamento_id=computacion.id, nivel="ingenieria",
                modalidad="presencial", norma_citacion="IEEE"),
        Carrera(nombre=TI, departamento_id=computacion_sd.id, nivel="ingenieria",
                modalidad="presencial", norma_citacion="APA 7", requiere_oponente=False),
        Carrera(nombre="Ingeniería de Software", departamento_id=computacion_lat.id, nivel="ingenieria",
                modalidad="presencial", norma_citacion="IEEE"),
        Carrera(nombre="Ingeniería Agropecuaria", departamento_id=vida_sd.id, nivel="ingenieria",
                modalidad="presencial", norma_citacion="APA 7"),
        Periodo(codigo="2026 II", inicio=date(2026, 10, 1), fin=date(2027, 2, 28)),
    ])
    db.commit()
    print("Estructura académica de demostración creada")


def _ajustar_santo_domingo(db):
    """La sede Santo Domingo tiene Agropecuaria, Biotecnología y Tecnologías de la Información, todas presenciales.

    Las bases creadas antes tenían TI en la matriz y Agropecuaria sola en Santo Domingo; esto las corrige
    una sola vez sin cambiar los identificadores, que usan los demás servicios.
    """
    sede = db.query(Sede).filter(Sede.nombre == SANTO_DOMINGO).one_or_none()
    if sede is None:
        return
    deptos = {d.nombre: d for d in db.query(Departamento).filter(Departamento.sede_id == sede.id)}
    vida = deptos.get(VIDA_Y_AGRICULTURA) or deptos.get("Ciencias Agropecuarias")
    if vida is None:
        vida = Departamento(nombre=VIDA_Y_AGRICULTURA, sede_id=sede.id)
        db.add(vida)
    vida.nombre = VIDA_Y_AGRICULTURA
    computacion = deptos.get(COMPUTACION)
    if computacion is None:
        computacion = Departamento(nombre=COMPUTACION, sede_id=sede.id)
        db.add(computacion)
    db.flush()

    ti = db.query(Carrera).filter(Carrera.nombre == TI).order_by(Carrera.id).first()
    if ti is not None and ti.departamento_id != computacion.id:
        ti.departamento_id = computacion.id
        ti.nivel = "ingenieria"
        ti.modalidad = "presencial"

    agro = db.query(Carrera).filter(Carrera.departamento_id == vida.id, Carrera.nombre == "Agropecuaria").one_or_none()
    if agro is not None:
        agro.nombre = "Ingeniería Agropecuaria"
        agro.modalidad = "presencial"

    if not db.query(Carrera).filter(Carrera.departamento_id == vida.id, Carrera.nombre == "Ingeniería en Biotecnología").count():
        db.add(Carrera(nombre="Ingeniería en Biotecnología", departamento_id=vida.id, nivel="ingenieria",
                       modalidad="presencial", norma_citacion="APA 7"))
    db.commit()
