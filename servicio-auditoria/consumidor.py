import hashlib
import json
import os
import time
from datetime import datetime

import pika

from config.database import SessionLocal
from models.bitacora import Registro, TrabajoCarrera

URL = os.getenv("RABBITMQ_URL", "amqp://tesis:tesis_dev@localhost:5672/")
GENESIS = "0" * 64


def calcular_hash(anterior, contenido):
    return hashlib.sha256((anterior + contenido).encode()).hexdigest()


def registrar(evento):
    with SessionLocal() as db:
        if db.query(Registro.id).filter(Registro.evento_id == evento["id"]).first():
            return
        ultimo = db.query(Registro).order_by(Registro.id.desc()).first()
        anterior = ultimo.hash if ultimo else GENESIS
        contenido = json.dumps(evento, sort_keys=True, ensure_ascii=False)
        actor = evento.get("actor") or {}
        db.add(Registro(
            evento_id=evento["id"], tipo=evento["tipo"], trabajo_id=evento.get("trabajo_id"),
            actor_id=actor.get("id"), actor_nombre=actor.get("nombre"),
            fecha=datetime.fromisoformat(evento["fecha"].replace("Z", "+00:00")),
            correlacion_id=evento.get("correlacion_id"), contenido=contenido,
            hash_anterior=anterior, hash=calcular_hash(anterior, contenido),
        ))
        if evento["tipo"] == "trabajo.creado":
            db.merge(TrabajoCarrera(trabajo_id=evento["trabajo_id"], carrera_id=evento["datos"]["carrera_id"]))
        db.commit()


def verificar_cadena(db):
    anterior = GENESIS
    for registro in db.query(Registro).order_by(Registro.id).yield_per(500):
        if registro.hash_anterior != anterior or registro.hash != calcular_hash(anterior, registro.contenido):
            return {"integra": False, "registro_alterado": registro.id}
        anterior = registro.hash
    return {"integra": True, "ultimo_hash": anterior}


# Escucha todos los eventos con un solo consumidor para mantener el orden de la cadena
def consumir():
    while True:
        try:
            conexion = pika.BlockingConnection(pika.URLParameters(URL))
            canal = conexion.channel()
            canal.exchange_declare("tesis.eventos", exchange_type="topic", durable=True)
            canal.exchange_declare("tesis.fallidos", exchange_type="fanout", durable=True)
            canal.queue_declare("auditoria.eventos", durable=True, arguments={"x-dead-letter-exchange": "tesis.fallidos"})
            canal.queue_bind("auditoria.eventos", "tesis.eventos", "#")
            canal.basic_qos(prefetch_count=1)
            print("Auditoría escuchando todos los eventos")
            for metodo, _propiedades, cuerpo in canal.consume("auditoria.eventos"):
                try:
                    registrar(json.loads(cuerpo))
                    canal.basic_ack(metodo.delivery_tag)
                except Exception as error:
                    print(f"No se pudo registrar el evento {error}")
                    canal.basic_nack(metodo.delivery_tag, requeue=not metodo.redelivered)
        except Exception as error:
            print(f"Auditoría en espera de RabbitMQ {type(error).__name__}")
            time.sleep(3)
