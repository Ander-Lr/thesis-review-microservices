from datetime import datetime, timezone

from sqlalchemy import Boolean, Column, DateTime, Float, Integer, String, Text, UniqueConstraint, text

from config.database import Base


def ahora():
    return datetime.now(timezone.utc)


# Cada carga es una version numerada e inmutable con su huella SHA256
class Version(Base):
    __tablename__ = "versiones"
    __table_args__ = (UniqueConstraint("trabajo_id", "numero"),)
    id = Column(Integer, primary_key=True, autoincrement=True)
    trabajo_id = Column(Integer, nullable=False, index=True)
    carrera_id = Column(Integer, nullable=False)
    numero = Column(Integer, nullable=False)
    formato = Column(String(10), nullable=False)
    nombre_original = Column(String(255), nullable=False)
    ruta = Column(String(255), nullable=False)
    tamano = Column(Integer, nullable=False)
    sha256 = Column(String(64), nullable=False)
    autor_id = Column(Integer, nullable=False)
    autor_nombre = Column(String(120), nullable=False)
    nota_cambios = Column(Text, default="")
    fecha = Column(DateTime(timezone=True), default=ahora)
    paginas_min = Column(Integer, nullable=False)
    paginas_max = Column(Integer, nullable=False)
    umbral_similitud = Column(Float, nullable=False)
    estado_pdf = Column(String(20), default="pendiente")
    errores = Column(Text, default="[]")
    paginas = Column(Integer, nullable=True)
    prerevision = Column(Text, default="{}")
    texto = Column(Text, default="[]")
    similitud = Column(Float, nullable=True)
    final = Column(Boolean, default=False)


class Bloqueo(Base):
    __tablename__ = "bloqueos"
    trabajo_id = Column(Integer, primary_key=True)
    bloqueado = Column(Boolean, default=False)
    motivo = Column(Text, default="")


class Outbox(Base):
    __tablename__ = "outbox"
    id = Column(String(36), primary_key=True)
    tipo = Column(String(60), nullable=False)
    contenido = Column(Text, nullable=False)
    enviado = Column(Boolean, default=False)
    creado_en = Column(DateTime(timezone=True), default=ahora)


class EventoProcesado(Base):
    __tablename__ = "eventos_procesados"
    id = Column(String(36), primary_key=True)


# La base de datos impide cambiar el archivo, la huella o el autor de una version y tambien borrarla
PROTECCION_INMUTABLE = text("""
CREATE OR REPLACE FUNCTION proteger_version() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Las versiones no se pueden borrar';
    END IF;
    IF NEW.sha256 <> OLD.sha256 OR NEW.ruta <> OLD.ruta OR NEW.numero <> OLD.numero
       OR NEW.autor_id <> OLD.autor_id OR NEW.trabajo_id <> OLD.trabajo_id THEN
        RAISE EXCEPTION 'Las versiones son inmutables';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS version_inmutable ON versiones;
CREATE TRIGGER version_inmutable BEFORE UPDATE OR DELETE ON versiones
FOR EACH ROW EXECUTE FUNCTION proteger_version();
""")
