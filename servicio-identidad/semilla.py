# Datos de demostracion que en produccion llegarian del sistema academico institucional
from models.usuario import AsignacionRol, Perfil, SegundoFactor, Usuario

PERIODO = "2026 II"

USUARIOS = [
    ("atorres@espe.edu.ec", "Ana Torres", "estudiante", [("estudiante", 1)]),
    ("lparedes@espe.edu.ec", "Luis Paredes", "estudiante", [("estudiante", 1)]),
    ("cvcalapucha@espe.edu.ec", "Carlos Calapucha", "estudiante", [("estudiante", 2)]),
    # Estudiantes de Tecnologías de la Información, sede Santo Domingo
    ("lnbohorquez@espe.edu.ec", "Laylin Naiz Bohorquez Chimbay", "estudiante", [("estudiante", 2)]),
    ("elchuico@espe.edu.ec", "Edith Lilian Chuico Navarrete", "estudiante", [("estudiante", 2)]),
    ("bscruz@espe.edu.ec", "Bryan Steven Cruz Quezada", "estudiante", [("estudiante", 2)]),
    ("scerazo1@espe.edu.ec", "Stefany Erazo Garrido", "estudiante", [("estudiante", 2)]),
    ("jaguevara11@espe.edu.ec", "Jordan Guevara Chalial", "estudiante", [("estudiante", 2)]),
    ("fcjimenez@espe.edu.ec", "Freddy Jimenez Davila", "estudiante", [("estudiante", 2)]),
    ("jdjimenez11@espe.edu.ec", "Juan David Jimenez Romero", "estudiante", [("estudiante", 2)]),
    ("allara1@espe.edu.ec", "Anderson Lenin Lara Chicaiza", "estudiante", [("estudiante", 2)]),
    ("agmejia2@espe.edu.ec", "Anthony Geovanny Mejia Gaibor", "estudiante", [("estudiante", 2)]),
    ("hmquintero@espe.edu.ec", "Helen Quintero Pinargote", "estudiante", [("estudiante", 2)]),
    ("pntapia1@espe.edu.ec", "Pamela Nicole Tapia Cardenas", "estudiante", [("estudiante", 2)]),
    ("cvega@espe.edu.ec", "Carla Vega", "docente", [("docente", 1)]),
    ("rmora@espe.edu.ec", "Raúl Mora", "docente", [("docente", 1)]),
    ("adnunez1@espe.edu.ec", "Alberto Daniel Nuñez Agurto", "docente", [("docente", 2)]),
    # Docentes de Tecnologías de la Información con sus áreas en el servicio académico
    ("debenavides@espe.edu.ec", "Diego Eduardo Benavides Astudillo", "docente", [("docente", 2)]),
    ("pfpuente@espe.edu.ec", "Pablo Francisco Puente Ponce", "docente", [("docente", 2)]),
    ("gjbrito@espe.edu.ec", "Geovanny José Brito Casanova", "docente", [("docente", 2)]),
    ("laortiz9@espe.edu.ec", "Luis Armando Ortiz Delgado", "docente", [("docente", 2)]),
    # Directora del Departamento de Ciencias de la Computación
    ("vimartinez1@espe.edu.ec", "Verónica Isabel Martínez Cepeda", "docente", [("docente", 2), ("director_departamento", 2)]),
    ("kjchuquitarco@espe.edu.ec", "Kevin Jair Chuquitarco Velasco", "docente", [("docente", 2)]),
    ("ggnarvaez@espe.edu.ec", "Gabriel Gustavo Narváez Chiliguano", "docente", [("docente", 2)]),
    # Director de la carrera de Tecnologías de la Información
    ("cacoronel@espe.edu.ec", "Christian Alfredo Coronel Guerrero", "docente", [("docente", 2), ("director_carrera", 2)]),
    ("dsalazar@espe.edu.ec", "Diana Salazar", "docente", [("director_carrera", 1), ("docente", 1)]),
    ("biblioteca@espe.edu.ec", "Biblioteca ESPE", "personal", [("biblioteca", None)]),
    ("admin@espe.edu.ec", "Administrador del sistema", "personal", [("administrador", None)]),
]


# Cuentas de prueba con correos inventados que se usaron antes de tener los correos reales; se borran al arrancar
RETIRADOS = ["dbenavides.demo@espe.edu.ec", "ppuente.demo@espe.edu.ec", "gbrito.demo@espe.edu.ec", "lortiz.demo@espe.edu.ec",
             "vmartinez.demo@espe.edu.ec", "kchuquitarco.demo@espe.edu.ec", "gnarvaez.demo@espe.edu.ec"]


def retirar_cuentas_de_prueba(db):
    ids = [i for (i,) in db.query(Usuario.id).filter(Usuario.correo.in_(RETIRADOS))]
    if not ids:
        return
    for modelo in (AsignacionRol, Perfil, SegundoFactor):
        db.query(modelo).filter(modelo.usuario_id.in_(ids)).delete(synchronize_session=False)
    db.query(Usuario).filter(Usuario.id.in_(ids)).delete(synchronize_session=False)
    db.commit()
    print(f"{len(ids)} cuentas de prueba retiradas")


# Crea las cuentas que faltan y deja los roles de las cuentas de demostración como dice esta lista,
# así un cambio de cargo llega a una base ya creada sin borrarla. No toca otras cuentas
def cargar_semilla(db):
    retirar_cuentas_de_prueba(db)
    existentes = {u.correo: u for u in db.query(Usuario)}
    nuevos = [u for u in USUARIOS if u[0] not in existentes]
    for correo, nombre, tipo, roles in USUARIOS:
        usuario = existentes.get(correo)
        if usuario is None:
            usuario = Usuario(correo=correo, nombre=nombre, tipo=tipo)
            db.add(usuario)
            db.flush()
        actuales = {(a.rol, a.carrera_id): a for a in db.query(AsignacionRol).filter(AsignacionRol.usuario_id == usuario.id)}
        for clave, asignacion in actuales.items():
            if clave not in roles:
                db.delete(asignacion)
        for rol, carrera_id in roles:
            if (rol, carrera_id) not in actuales:
                db.add(AsignacionRol(usuario_id=usuario.id, rol=rol, carrera_id=carrera_id, periodo=PERIODO))
    db.commit()
    if nuevos:
        print(f"{len(nuevos)} usuarios de demostración creados")
