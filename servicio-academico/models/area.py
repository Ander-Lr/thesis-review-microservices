from sqlalchemy import Column, ForeignKey, Integer, String, Text, UniqueConstraint

from config.database import Base


# Sub-área de conocimiento para emparejar tesis y docentes
# campo_cine: CINE-F 2013 de la UNESCO, la misma clasificación de los títulos en el SNIESE
# codigo_unesco: nomenclatura UNESCO de ciencia y tecnología, solo cuando hay un código que de verdad corresponde
class Area(Base):
    __tablename__ = "areas"
    codigo = Column(String(10), primary_key=True)
    nombre = Column(String(80), nullable=False)
    campo_cine = Column(String(10), nullable=False)
    codigo_unesco = Column(String(10), nullable=True)
    descripcion = Column(Text, default="")
    # Palabras del tema que hacen pensar en esta área; separadas por coma
    palabras_clave = Column(Text, default="")


# El docente se identifica por su correo institucional, que es igual en todos los servicios
class PerfilDocente(Base):
    __tablename__ = "perfiles_docentes"
    correo = Column(String(120), primary_key=True)
    nombre = Column(String(120), nullable=False)


class TituloDocente(Base):
    __tablename__ = "titulos_docentes"
    id = Column(Integer, primary_key=True, autoincrement=True)
    correo = Column(String(120), ForeignKey("perfiles_docentes.correo"), nullable=False)
    titulo = Column(String(200), nullable=False)
    nivel = Column(String(20), nullable=False)  # grado, diplomado, especializacion, maestria o doctorado
    # Campo de conocimiento tal como figura en el certificado del SNIESE
    campo = Column(String(80), nullable=True)


# Relación N:M; prioridad 1 es el área principal y 2 la secundaria
class DocenteArea(Base):
    __tablename__ = "docentes_areas"
    __table_args__ = (UniqueConstraint("correo", "area"),)
    id = Column(Integer, primary_key=True, autoincrement=True)
    correo = Column(String(120), ForeignKey("perfiles_docentes.correo"), nullable=False)
    area = Column(String(10), ForeignKey("areas.codigo"), nullable=False)
    prioridad = Column(Integer, nullable=False)


# Materia de la malla; su área sirve para saber en qué está fuerte quien la dicta
class Asignatura(Base):
    __tablename__ = "asignaturas"
    codigo = Column(String(20), primary_key=True)
    nombre = Column(String(120), nullable=False)
    area = Column(String(10), ForeignKey("areas.codigo"), nullable=True)


# Distributivo del periodo: qué docente dicta cada NRC
class CargaDocente(Base):
    __tablename__ = "carga_docente"
    __table_args__ = (UniqueConstraint("periodo", "nrc"),)
    id = Column(Integer, primary_key=True, autoincrement=True)
    periodo = Column(String(10), nullable=False)
    nrc = Column(String(10), nullable=False)
    pao = Column(Integer, nullable=False)
    # Horas semanales de clase del NRC, como figuran en el horario
    horas = Column(Integer, nullable=True)
    asignatura = Column(String(20), ForeignKey("asignaturas.codigo"), nullable=False)
    correo = Column(String(120), ForeignKey("perfiles_docentes.correo"), nullable=False)


# Estudiantes de la unidad de integración curricular que tutoriza cada docente en el periodo
class TutoriaUIC(Base):
    __tablename__ = "tutorias_uic"
    __table_args__ = (UniqueConstraint("periodo", "correo"),)
    id = Column(Integer, primary_key=True, autoincrement=True)
    periodo = Column(String(10), nullable=False)
    correo = Column(String(120), ForeignKey("perfiles_docentes.correo"), nullable=False)
    estudiantes = Column(Integer, nullable=False)
