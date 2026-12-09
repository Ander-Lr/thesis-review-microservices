from sqlalchemy import Column, DateTime, Integer, String, Text, text

from config.database import Base


# Cada registro guarda el hash del anterior
# Si alguien altera un registro la cadena deja de cuadrar y se detecta
class Registro(Base):
    __tablename__ = "bitacora"
    id = Column(Integer, primary_key=True, autoincrement=True)
    evento_id = Column(String(36), unique=True, nullable=False)
    tipo = Column(String(60), nullable=False, index=True)
    trabajo_id = Column(Integer, index=True)
    actor_id = Column(Integer)
    actor_nombre = Column(String(120))
    fecha = Column(DateTime(timezone=True), nullable=False)
    correlacion_id = Column(String(36))
    contenido = Column(Text, nullable=False)
    hash_anterior = Column(String(64), nullable=False)
    hash = Column(String(64), nullable=False)


# Copia local de la carrera de cada trabajo para filtrar lo que ve cada director
class TrabajoCarrera(Base):
    __tablename__ = "trabajo_carrera"
    trabajo_id = Column(Integer, primary_key=True)
    carrera_id = Column(Integer, nullable=False)


# La base de datos rechaza cualquier UPDATE o DELETE sobre la bitacora
SOLO_AGREGAR = text("""
CREATE OR REPLACE FUNCTION bitacora_inmutable() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'La bitácora de auditoría no se puede modificar ni borrar';
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS bitacora_solo_agregar ON bitacora;
CREATE TRIGGER bitacora_solo_agregar BEFORE UPDATE OR DELETE ON bitacora
FOR EACH ROW EXECUTE FUNCTION bitacora_inmutable();
DROP TRIGGER IF EXISTS bitacora_sin_truncate ON bitacora;
CREATE TRIGGER bitacora_sin_truncate BEFORE TRUNCATE ON bitacora
FOR EACH STATEMENT EXECUTE FUNCTION bitacora_inmutable();
""")
