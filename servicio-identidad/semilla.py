# Datos de demostracion que en produccion llegarian del sistema academico institucional
from models.usuario import AsignacionRol, Usuario

PERIODO = "2026 II"

USUARIOS = [
    ("atorres@espe.edu.ec", "Ana Torres", "estudiante", [("estudiante", 1)]),
    ("lparedes@espe.edu.ec", "Luis Paredes", "estudiante", [("estudiante", 1)]),
    ("cvega@espe.edu.ec", "Carla Vega", "docente", [("docente", 1), ("director_carrera", 2)]),
    ("rmora@espe.edu.ec", "Raúl Mora", "docente", [("docente", 1)]),
    ("dsalazar@espe.edu.ec", "Diana Salazar", "docente", [("director_carrera", 1), ("docente", 1)]),
    ("biblioteca@espe.edu.ec", "Biblioteca ESPE", "personal", [("biblioteca", None)]),
    ("admin@espe.edu.ec", "Administrador del sistema", "personal", [("administrador", None)]),
]


def cargar_semilla(db):
    if db.query(Usuario).count() > 0:
        return
    for correo, nombre, tipo, roles in USUARIOS:
        usuario = Usuario(correo=correo, nombre=nombre, tipo=tipo)
        db.add(usuario)
        db.flush()
        for rol, carrera_id in roles:
            db.add(AsignacionRol(usuario_id=usuario.id, rol=rol, carrera_id=carrera_id, periodo=PERIODO))
    db.commit()
    print("Usuarios de demostración creados")
