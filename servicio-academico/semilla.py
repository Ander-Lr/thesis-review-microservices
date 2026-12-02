from datetime import date

from models.estructura import Carrera, Departamento, Periodo, Sede


def cargar_semilla(db):
    if db.query(Sede).count() > 0:
        return
    matriz = Sede(nombre="Matriz Sangolquí")
    latacunga = Sede(nombre="Sede Latacunga")
    santo_domingo = Sede(nombre="Sede Santo Domingo")
    db.add_all([matriz, latacunga, santo_domingo])
    db.flush()

    computacion = Departamento(nombre="Ciencias de la Computación", sede_id=matriz.id)
    computacion_lat = Departamento(nombre="Ciencias de la Computación", sede_id=latacunga.id)
    agropecuarias = Departamento(nombre="Ciencias Agropecuarias", sede_id=santo_domingo.id)
    db.add_all([computacion, computacion_lat, agropecuarias])
    db.flush()

    db.add_all([
        Carrera(nombre="Ingeniería de Software", departamento_id=computacion.id, nivel="ingenieria",
                modalidad="presencial", norma_citacion="IEEE"),
        Carrera(nombre="Tecnologías de la Información", departamento_id=computacion.id, nivel="licenciatura",
                modalidad="en linea", norma_citacion="APA 7", requiere_oponente=False),
        Carrera(nombre="Ingeniería de Software", departamento_id=computacion_lat.id, nivel="ingenieria",
                modalidad="presencial", norma_citacion="IEEE"),
        Carrera(nombre="Agropecuaria", departamento_id=agropecuarias.id, nivel="ingenieria",
                modalidad="dual", norma_citacion="APA 7"),
        Periodo(codigo="2026 II", inicio=date(2026, 10, 1), fin=date(2027, 2, 28)),
    ])
    db.commit()
    print("Estructura académica de demostración creada")
