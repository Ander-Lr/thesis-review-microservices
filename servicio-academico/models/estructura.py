from sqlalchemy import Boolean, Column, Date, Float, ForeignKey, Integer, String
from config.database import Base


class Sede(Base):
    __tablename__ = "sedes"
    id = Column(Integer, primary_key=True, autoincrement=True)
    nombre = Column(String(80), unique=True, nullable=False)


class Departamento(Base):
    __tablename__ = "departamentos"
    id = Column(Integer, primary_key=True, autoincrement=True)
    nombre = Column(String(120), nullable=False)
    sede_id = Column(Integer, ForeignKey("sedes.id"), nullable=False)


# Cada carrera guarda sus parametros de la Guia metodologica
class Carrera(Base):
    __tablename__ = "carreras"
    id = Column(Integer, primary_key=True, autoincrement=True)
    nombre = Column(String(120), nullable=False)
    departamento_id = Column(Integer, ForeignKey("departamentos.id"), nullable=False)
    nivel = Column(String(20), nullable=False)
    modalidad = Column(String(20), nullable=False)
    norma_citacion = Column(String(10), default="APA 7")
    paginas_min = Column(Integer, default=60)
    paginas_max = Column(Integer, default=120)
    umbral_similitud = Column(Float, default=10.0)
    requiere_oponente = Column(Boolean, default=True)


class Periodo(Base):
    __tablename__ = "periodos"
    id = Column(Integer, primary_key=True, autoincrement=True)
    codigo = Column(String(20), unique=True, nullable=False)
    inicio = Column(Date, nullable=False)
    fin = Column(Date, nullable=False)
    activo = Column(Boolean, default=True)
