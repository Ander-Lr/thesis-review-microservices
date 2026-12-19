# Datos de demostracion que en produccion llegarian del sistema academico institucional
from models.usuario import AsignacionRol, Usuario

PERIODO = "2026 II"

USUARIOS = [
    ("atorres@espe.edu.ec", "Ana Torres", "estudiante", [("estudiante", 1)]),
    ("lparedes@espe.edu.ec", "Luis Paredes", "estudiante", [("estudiante", 1)]),
    ("cvcalapucha@espe.edu.ec", "Carlos Calapucha", "estudiante", [("estudiante", 2)]),
    ("cvega@espe.edu.ec", "Carla Vega", "docente", [("docente", 1), ("director_carrera", 2)]),
    ("rmora@espe.edu.ec", "Raúl Mora", "docente", [("docente", 1)]),
    ("adnunez1@espe.edu.ec", "Alberto Daniel Nuñez Agurto", "docente", [("docente", 2)]),
    # Docentes de Tecnologías de la Información con sus áreas en el servicio académico
    # Los correos .demo son inventados para la demostración
    ("dbenavides.demo@espe.edu.ec", "Diego Eduardo Benavides Astudillo", "docente", [("docente", 2)]),
    ("ppuente.demo@espe.edu.ec", "Pablo Francisco Puente Ponce", "docente", [("docente", 2)]),
    ("gbrito.demo@espe.edu.ec", "Geovanny José Brito Casanova", "docente", [("docente", 2)]),
    ("lortiz.demo@espe.edu.ec", "Luis Armando Ortiz Delgado", "docente", [("docente", 2)]),
    ("vmartinez.demo@espe.edu.ec", "Verónica Isabel Martínez Cepeda", "docente", [("docente", 2)]),
    ("kchuquitarco.demo@espe.edu.ec", "Kevin Jair Chuquitarco Velasco", "docente", [("docente", 2)]),
    ("gnarvaez.demo@espe.edu.ec", "Gabriel Gustavo Narváez Chiliguano", "docente", [("docente", 2)]),
    ("dsalazar@espe.edu.ec", "Diana Salazar", "docente", [("director_carrera", 1), ("docente", 1)]),
    ("biblioteca@espe.edu.ec", "Biblioteca ESPE", "personal", [("biblioteca", None)]),
    ("admin@espe.edu.ec", "Administrador del sistema", "personal", [("administrador", None)]),
]


# Solo crea las cuentas que faltan, así se pueden sumar cuentas sin borrar la base
def cargar_semilla(db):
    existentes = {correo for (correo,) in db.query(Usuario.correo)}
    nuevos = [u for u in USUARIOS if u[0] not in existentes]
    for correo, nombre, tipo, roles in nuevos:
        usuario = Usuario(correo=correo, nombre=nombre, tipo=tipo)
        db.add(usuario)
        db.flush()
        for rol, carrera_id in roles:
            db.add(AsignacionRol(usuario_id=usuario.id, rol=rol, carrera_id=carrera_id, periodo=PERIODO))
    db.commit()
    if nuevos:
        print(f"{len(nuevos)} usuarios de demostración creados")
