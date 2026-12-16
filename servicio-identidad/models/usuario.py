from sqlalchemy import Boolean, Column, ForeignKey, Integer, String, Text
from config.database import Base


class Usuario(Base):
    __tablename__ = "usuarios"
    id = Column(Integer, primary_key=True, autoincrement=True)
    correo = Column(String(120), unique=True, nullable=False)
    nombre = Column(String(120), nullable=False)
    tipo = Column(String(20), nullable=False)
    activo = Column(Boolean, default=True)


# Un rol vale solo dentro de una carrera y un periodo
# carrera_id vacio significa rol global como administrador o biblioteca
class AsignacionRol(Base):
    __tablename__ = "asignaciones_rol"
    id = Column(Integer, primary_key=True, autoincrement=True)
    usuario_id = Column(Integer, ForeignKey("usuarios.id"), nullable=False)
    rol = Column(String(30), nullable=False)
    carrera_id = Column(Integer, nullable=True)
    periodo = Column(String(20), nullable=False)
    activo = Column(Boolean, default=True)


# Datos que el usuario edita en su perfil y que no vienen del sistema académico
class Perfil(Base):
    __tablename__ = "perfiles"
    usuario_id = Column(Integer, ForeignKey("usuarios.id"), primary_key=True)
    telefono = Column(String(20), nullable=True)


# Verificación en dos pasos con app autenticadora
# Queda pendiente hasta que el usuario confirma un código y así no se activa por error
class SegundoFactor(Base):
    __tablename__ = "segundos_factores"
    usuario_id = Column(Integer, ForeignKey("usuarios.id"), primary_key=True)
    secreto_cifrado = Column(Text, nullable=False)
    activo = Column(Boolean, default=False, nullable=False)
    ultimo_paso = Column(Integer, nullable=True)
