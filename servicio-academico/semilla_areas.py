# Catálogo de áreas y perfiles de docentes de demostración
# Los títulos salen de los certificados del SNIESE; el número de cédula no se guarda porque no hace falta
# Los correos terminados en .demo son inventados para la demostración: reemplácelos por los reales
from models.area import Area, DocenteArea, PerfilDocente, TituloDocente

AREAS = [
    ("SOF", "Ingeniería de software", "0613", "1203.11",
     "Desarrollo, arquitectura y calidad de software y aplicaciones",
     "software,aplicacion,aplicaciones,app,web,movil,plataforma,sistema web,microservicios,arquitectura de software,api,"
     "desarrollo,framework,usabilidad,pruebas de software"),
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
    ("DEV", "DevOps y computación en la nube", "0613", None,
     "Integración y despliegue continuo, contenedores e infraestructura en la nube",
     "devops,nube,cloud,contenedores,docker,kubernetes,despliegue,ci/cd,integracion continua,infraestructura,serverless"),
]

# correo, nombre, [(título, nivel, campo del certificado)], [(área, prioridad)]
DOCENTES = [
    ("dbenavides.demo@espe.edu.ec", "Diego Eduardo Benavides Astudillo",
     [("Doctor en Informática", "doctorado", "Tecnologías de la información y la comunicación (TIC)"), ("Magíster en Gerencia de Sistemas", "maestria", "Ciencias sociales, educación comercial y derecho"),
      ("Ingeniero en Sistemas Informáticos y de Computación", "grado", "Ciencias")],
     [("GTI", 1), ("SOF", 2)]),
    ("adnunez1@espe.edu.ec", "Alberto Daniel Nuñez Agurto",
     [("Doctor en Ciencias Informáticas", "doctorado", "Tecnologías de la información y la comunicación (TIC)"), ("Magíster en Gerencia de Sistemas", "maestria", "Ciencias sociales, educación comercial y derecho"),
      ("Ingeniero de Sistemas y Computación", "grado", "Ciencias")],
     [("GTI", 1), ("SOF", 2)]),
    ("ppuente.demo@espe.edu.ec", "Pablo Francisco Puente Ponce",
     [("Magíster en Ingeniería de Software", "maestria", "Tecnologías de la información y la comunicación (TIC)"), ("Ingeniero en Sistemas Computacionales", "grado", "Ciencias")],
     [("SOF", 1)]),
    ("gbrito.demo@espe.edu.ec", "Geovanny José Brito Casanova",
     [("Magíster en Ciencia de Datos", "maestria", "Tecnologías de la información y la comunicación (TIC)"), ("Máster Universitario en Desarrollo y Operaciones (DevOps)", "maestria", "Tecnologías de la información y la comunicación (TIC)"),
      ("Ingeniero en Sistemas", "grado", "Ciencias")],
     [("DAT", 1), ("DEV", 2)]),
    ("lortiz.demo@espe.edu.ec", "Luis Armando Ortiz Delgado",
     [("Máster Universitario en Análisis y Visualización de Datos Masivos", "maestria", "Tecnologías de la información y la comunicación (TIC)"), ("Ingeniero Informático", "grado", "Ciencias")],
     [("DAT", 1)]),
    ("vmartinez.demo@espe.edu.ec", "Verónica Isabel Martínez Cepeda",
     [("Máster Universitario en Análisis y Visualización de Datos Masivos", "maestria", "Tecnologías de la información y la comunicación (TIC)"),
      ("Magíster en Gerencia de Sistemas", "maestria", "Ciencias sociales, educación comercial y derecho"), ("Ingeniera en Sistemas e Informática", "grado", "Ciencias")],
     [("DAT", 1), ("GTI", 2)]),
    ("kchuquitarco.demo@espe.edu.ec", "Kevin Jair Chuquitarco Velasco",
     [("Máster Universitario en Ciberseguridad", "maestria", "Tecnologías de la información y la comunicación (TIC)"),
      ("Magíster en Educación, mención Docencia e Investigación en Educación Superior", "maestria", "Educación"),
      ("Ingeniero de Software", "grado", "Tecnologías de la información y la comunicación (TIC)")],
     [("SEG", 1), ("SOF", 2)]),
    ("gnarvaez.demo@espe.edu.ec", "Gabriel Gustavo Narváez Chiliguano",
     [("Magíster en Ciberseguridad", "maestria", "Tecnologías de la información y la comunicación (TIC)"), ("Especialista en Servicios y Redes de Telecomunicaciones", "especializacion", None),
      ("Ingeniero en Electrónica y Telecomunicaciones", "grado", "Ingeniería, industria y construcción")],
     [("RED", 1), ("SEG", 2)]),
]


# Solo agrega lo que falta: se puede correr en cada arranque sin duplicar ni pisar cambios del administrador
def cargar_areas(db):
    existentes = {a.codigo for a in db.query(Area)}
    for codigo, nombre, cine, unesco, descripcion, claves in AREAS:
        if codigo not in existentes:
            db.add(Area(codigo=codigo, nombre=nombre, campo_cine=cine, codigo_unesco=unesco,
                        descripcion=descripcion, palabras_clave=claves))
    db.flush()
    docentes = {p.correo for p in db.query(PerfilDocente)}
    nuevos = [d for d in DOCENTES if d[0] not in docentes]
    for correo, nombre, titulos, areas in nuevos:
        db.add(PerfilDocente(correo=correo, nombre=nombre))
        db.flush()
        db.add_all(TituloDocente(correo=correo, titulo=t, nivel=n, campo=c) for t, n, c in titulos)
        db.add_all(DocenteArea(correo=correo, area=a, prioridad=p) for a, p in areas)
    db.commit()
    if nuevos:
        print(f"{len(nuevos)} perfiles de docentes creados")
