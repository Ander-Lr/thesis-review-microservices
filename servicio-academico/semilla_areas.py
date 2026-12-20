# Catálogo de áreas, perfiles de docentes y distributivo del periodo 202651 de la carrera de TI, sede Santo Domingo
# Correos institucionales reales de los docentes; no se guardan números de cédula
from sqlalchemy import inspect, text

from controllers.area_controller import PERIODO_VIGENTE
from models.area import Area, Asignatura, CargaDocente, DocenteArea, PerfilDocente, TituloDocente, TutoriaUIC

AREAS = [
    ("SOF", "Ingeniería de software", "0613", "1203.11",
     "Desarrollo, arquitectura y calidad de software y aplicaciones",
     "software,aplicacion,aplicaciones,app,movil,arquitectura de software,patrones de diseño,requisitos,"
     "desarrollo,framework,usabilidad,pruebas de software,calidad de software,metodologias agiles,scrum"),
    ("WEB", "Desarrollo web y sistemas distribuidos", "0613", None,
     "Aplicaciones web, servicios, integración de componentes y sistemas distribuidos",
     "web,sistema web,pagina web,portal,plataforma,plataforma web,frontend,backend,api,rest,graphql,microservicios,"
     "distribuido,distribuidos,distribuidas,integracion,componentes,servicios web"),
    ("DAT", "Ciencia de datos e inteligencia artificial", "0613", "1203.04",
     "Analítica, aprendizaje automático, big data y visualización",
     "datos,big data,aprendizaje automatico,machine learning,inteligencia artificial,ia,deep learning,redes neuronales,"
     "mineria de datos,prediccion,predictivo,clasificacion,analitica,visualizacion,modelo"),
    ("SEG", "Ciberseguridad", "0612", None,
     "Seguridad de la información, redes y aplicaciones",
     "seguridad,ciberseguridad,vulnerabilidad,vulnerabilidades,malware,botnet,botnets,ataque,ataques,intrusion,intrusiones,"
     "criptografia,cifrado,pentesting,hacking,phishing,amenaza,amenazas,mitigacion,forense"),
    ("RED", "Redes, telecomunicaciones e IoT", "0612", "3325",
     "Redes de datos, telecomunicaciones e internet de las cosas",
     "red,redes,iot,internet de las cosas,sensor,sensores,telecomunicaciones,sdn,wifi,inalambrica,enrutamiento,5g,"
     "esp32,mqtt,trafico,protocolo,protocolos"),
    ("GTI", "Gestión de TI y sistemas de información", "0413", "1203.18",
     "Gobierno de TI, procesos y sistemas de información en organizaciones",
     "gestion,gobierno de ti,itil,cobit,erp,procesos,sistema de informacion,transformacion digital,empresa,empresas,"
     "organizacion,auditoria informatica,indicadores"),
    ("DEV", "Infraestructura, DevOps y nube", "0612", None,
     "Sistemas operativos, servidores, contenedores, despliegue continuo e infraestructura en la nube",
     "devops,nube,cloud,contenedores,docker,kubernetes,despliegue,ci/cd,integracion continua,infraestructura,serverless,"
     "servidor,servidores,sistema operativo,sistemas operativos,linux,virtualizacion,centro de datos,mantenimiento"),
]

# correo, nombre, [(título, nivel, campo del certificado)], [(área, prioridad)]
DOCENTES = [
    ("debenavides@espe.edu.ec", "Diego Eduardo Benavides Astudillo",
     [("Doctor en Informática", "doctorado", "Tecnologías de la información y la comunicación (TIC)"), ("Magíster en Gerencia de Sistemas", "maestria", "Ciencias sociales, educación comercial y derecho"),
      ("Ingeniero en Sistemas Informáticos y de Computación", "grado", "Ciencias")],
     [("GTI", 1), ("SOF", 2)]),
    ("adnunez1@espe.edu.ec", "Alberto Daniel Nuñez Agurto",
     [("Doctor en Ciencias Informáticas", "doctorado", "Tecnologías de la información y la comunicación (TIC)"), ("Magíster en Gerencia de Sistemas", "maestria", "Ciencias sociales, educación comercial y derecho"),
      ("Ingeniero de Sistemas y Computación", "grado", "Ciencias")],
     [("GTI", 1), ("SOF", 2)]),
    ("pfpuente@espe.edu.ec", "Pablo Francisco Puente Ponce",
     [("Magíster en Ingeniería de Software", "maestria", "Tecnologías de la información y la comunicación (TIC)"), ("Ingeniero en Sistemas Computacionales", "grado", "Ciencias")],
     [("SOF", 1)]),
    ("gjbrito@espe.edu.ec", "Geovanny José Brito Casanova",
     [("Magíster en Ciencia de Datos", "maestria", "Tecnologías de la información y la comunicación (TIC)"), ("Máster Universitario en Desarrollo y Operaciones (DevOps)", "maestria", "Tecnologías de la información y la comunicación (TIC)"),
      ("Ingeniero en Sistemas", "grado", "Ciencias")],
     [("DAT", 1), ("DEV", 2)]),
    ("laortiz9@espe.edu.ec", "Luis Armando Ortiz Delgado",
     [("Máster Universitario en Análisis y Visualización de Datos Masivos", "maestria", "Tecnologías de la información y la comunicación (TIC)"), ("Ingeniero Informático", "grado", "Ciencias")],
     [("DAT", 1)]),
    ("vimartinez1@espe.edu.ec", "Verónica Isabel Martínez Cepeda",
     [("Máster Universitario en Análisis y Visualización de Datos Masivos", "maestria", "Tecnologías de la información y la comunicación (TIC)"),
      ("Magíster en Gerencia de Sistemas", "maestria", "Ciencias sociales, educación comercial y derecho"), ("Ingeniera en Sistemas e Informática", "grado", "Ciencias")],
     [("DAT", 1), ("GTI", 2)]),
    ("kjchuquitarco@espe.edu.ec", "Kevin Jair Chuquitarco Velasco",
     [("Máster Universitario en Ciberseguridad", "maestria", "Tecnologías de la información y la comunicación (TIC)"),
      ("Magíster en Educación, mención Docencia e Investigación en Educación Superior", "maestria", "Educación"),
      ("Ingeniero de Software", "grado", "Tecnologías de la información y la comunicación (TIC)")],
     [("SEG", 1), ("SOF", 2)]),
    ("ggnarvaez@espe.edu.ec", "Gabriel Gustavo Narváez Chiliguano",
     [("Magíster en Ciberseguridad", "maestria", "Tecnologías de la información y la comunicación (TIC)"), ("Especialista en Servicios y Redes de Telecomunicaciones", "especializacion", None),
      ("Ingeniero en Electrónica y Telecomunicaciones", "grado", "Ingeniería, industria y construcción")],
     [("RED", 1), ("SEG", 2)]),
    ("cacoronel@espe.edu.ec", "Christian Alfredo Coronel Guerrero",
     [("Magíster en Tecnologías de la Información con mención en Transformación Digital e Innovación", "maestria", "Tecnologías de la información y la comunicación (TIC)"),
      ("Magíster en Gerencia de Sistemas", "maestria", "Ciencias sociales, educación comercial y derecho"),
      ("Diploma Superior en Gestión para el Aprendizaje Universitario", "diplomado", "Ciencias sociales, educación comercial y derecho"),
      ("Ingeniero en Sistemas e Informática", "grado", "Ciencias")],
     [("GTI", 1), ("DEV", 2)]),
]

# Materias técnicas de la malla y su área; las de ciencias básicas y formación general no cuentan para revisar tesis
ASIGNATURAS = [
    ("COMP-A0J07", "Programación orientada a objetos", "SOF"),
    ("COMP-A0J09", "Estructura de datos", "SOF"),
    ("COMP-A0G05", "Interfaces y multimedia", "SOF"),
    ("COMP-A0G22", "Arquitectura de software", "SOF"),
    ("COMP-A0G03", "Fundamentos de sistemas web", "WEB"),
    ("COMP-A0G08", "Aplicación de tecnologías web", "WEB"),
    ("COMP-A0G13", "Desarrollo web para la integración de tecnologías", "WEB"),
    ("COMP-A0G14", "Programación integrativa de componentes web", "WEB"),
    ("COMP-A0G17", "Aplicaciones distribuidas", "WEB"),
    ("COMP-A0H05", "Inteligencia artificial", "DAT"),
    ("COMP-A0H07", "Minería de datos", "DAT"),
    ("COMP-A0I10", "Seguridad informática", "SEG"),
    ("ELEE-A0442", "Computación digital", "RED"),
    ("ELEE-A0344", "Redes de comunicaciones", "RED"),
    ("COMP-A0I06", "Internetworking", "RED"),
    ("COMP-A0I11", "Tecnologías emergentes", "RED"),
    ("COMP-A0I02", "Sistemas operativos", "DEV"),
    ("COMP-A0I03", "Administración y mantenimiento de sistemas", "DEV"),
]

# Horario 202651: NRC, PAO, materia, docente. Solo docentes registrados en el sistema
CARGA = [
    ("37342", 2, 6, "COMP-A0J07", "vimartinez1@espe.edu.ec"),
    ("32794", 2, 6, "ELEE-A0442", "ggnarvaez@espe.edu.ec"),
    ("32800", 3, 6, "COMP-A0J09", "pfpuente@espe.edu.ec"),
    ("32799", 3, 4, "COMP-A0I02", "cacoronel@espe.edu.ec"),
    ("32802", 4, 6, "COMP-A0G03", "kjchuquitarco@espe.edu.ec"),
    ("32804", 4, 6, "ELEE-A0344", "ggnarvaez@espe.edu.ec"),
    ("32801", 4, 4, "COMP-A0G05", "pfpuente@espe.edu.ec"),
    ("32803", 4, 4, "COMP-A0I03", "cacoronel@espe.edu.ec"),
    ("32809", 5, 6, "COMP-A0I06", "adnunez1@espe.edu.ec"),
    ("32807", 5, 4, "COMP-A0G08", "laortiz9@espe.edu.ec"),
    ("32815", 6, 6, "COMP-A0G13", "gjbrito@espe.edu.ec"),
    ("32813", 6, 6, "COMP-A0H05", "debenavides@espe.edu.ec"),
    ("32816", 6, 4, "COMP-A0G14", "laortiz9@espe.edu.ec"),
    ("32820", 7, 6, "COMP-A0G17", "gjbrito@espe.edu.ec"),
    ("32824", 7, 6, "COMP-A0I10", "adnunez1@espe.edu.ec"),
    ("32823", 7, 4, "COMP-A0H07", "debenavides@espe.edu.ec"),
    ("32828", 8, 6, "COMP-A0G22", "kjchuquitarco@espe.edu.ec"),
    ("32830", 8, 4, "COMP-A0I11", "ggnarvaez@espe.edu.ec"),
]

# Cuentas de prueba con correos inventados que se usaron antes de tener los correos reales
RETIRADOS = ["dbenavides.demo@espe.edu.ec", "ppuente.demo@espe.edu.ec", "gbrito.demo@espe.edu.ec", "lortiz.demo@espe.edu.ec",
             "vmartinez.demo@espe.edu.ec", "kchuquitarco.demo@espe.edu.ec", "gnarvaez.demo@espe.edu.ec"]

# Docentes tutores de la UIC y cuántos estudiantes tienen en el periodo
TUTORIAS_UIC = [
    ("kjchuquitarco@espe.edu.ec", 2), ("ggnarvaez@espe.edu.ec", 3), ("vimartinez1@espe.edu.ec", 2),
    ("gjbrito@espe.edu.ec", 2), ("adnunez1@espe.edu.ec", 2), ("pfpuente@espe.edu.ec", 1),
]


# Solo agrega lo que falta: se puede correr en cada arranque sin duplicar ni pisar cambios del administrador
def _actualizar_esquema(db):
    """Agrega columnas nuevas a bases creadas antes; create_all solo crea tablas que no existen"""
    columnas = {c["name"] for c in inspect(db.get_bind()).get_columns("carga_docente")}
    if "horas" not in columnas:
        db.execute(text("ALTER TABLE carga_docente ADD COLUMN horas INTEGER"))
        db.commit()


def _retirar_cuentas_de_prueba(db):
    db.query(CargaDocente).filter(CargaDocente.correo.in_(RETIRADOS)).delete(synchronize_session=False)
    db.query(TutoriaUIC).filter(TutoriaUIC.correo.in_(RETIRADOS)).delete(synchronize_session=False)
    db.query(DocenteArea).filter(DocenteArea.correo.in_(RETIRADOS)).delete(synchronize_session=False)
    db.query(TituloDocente).filter(TituloDocente.correo.in_(RETIRADOS)).delete(synchronize_session=False)
    db.query(PerfilDocente).filter(PerfilDocente.correo.in_(RETIRADOS)).delete(synchronize_session=False)


def cargar_areas(db):
    _actualizar_esquema(db)
    _retirar_cuentas_de_prueba(db)
    # El catálogo de áreas no lo edita nadie en la aplicación, así que se mantiene igual al código
    for codigo, nombre, cine, unesco, descripcion, claves in AREAS:
        db.merge(Area(codigo=codigo, nombre=nombre, campo_cine=cine, codigo_unesco=unesco,
                      descripcion=descripcion, palabras_clave=claves))
    db.flush()
    docentes = {p.correo for p in db.query(PerfilDocente)}
    nuevos = [d for d in DOCENTES if d[0] not in docentes]
    for correo, nombre, titulos, areas in nuevos:
        db.add(PerfilDocente(correo=correo, nombre=nombre))
        db.flush()
        db.add_all(TituloDocente(correo=correo, titulo=t, nivel=n, campo=c) for t, n, c in titulos)
        db.add_all(DocenteArea(correo=correo, area=a, prioridad=p) for a, p in areas)
    db.flush()
    # El área de una materia sí la puede corregir el administrador: solo se agregan las que faltan
    materias = {a.codigo for a in db.query(Asignatura)}
    db.add_all(Asignatura(codigo=c, nombre=n, area=a) for c, n, a in ASIGNATURAS if c not in materias)
    db.flush()
    if db.query(CargaDocente).filter(CargaDocente.periodo == PERIODO_VIGENTE).count() == 0:
        db.add_all(CargaDocente(periodo=PERIODO_VIGENTE, nrc=nrc, pao=pao, horas=h, asignatura=a, correo=c) for nrc, pao, h, a, c in CARGA)
        db.add_all(TutoriaUIC(periodo=PERIODO_VIGENTE, correo=c, estudiantes=n) for c, n in TUTORIAS_UIC)
    # Completa las horas en distributivos cargados antes de guardarlas
    horas = {nrc: h for nrc, _, h, _, _ in CARGA}
    for fila in db.query(CargaDocente).filter(CargaDocente.periodo == PERIODO_VIGENTE, CargaDocente.horas.is_(None)):
        fila.horas = horas.get(fila.nrc)
    db.commit()
    if nuevos:
        print(f"{len(nuevos)} perfiles de docentes creados")
