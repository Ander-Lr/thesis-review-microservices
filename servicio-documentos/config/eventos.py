import json
import os
import threading
import time
import uuid
from datetime import datetime, timezone

import pika

from config.database import SessionLocal

URL = os.getenv("RABBITMQ_URL", "amqp://tesis:tesis_dev@localhost:5672/")
EXCHANGE = "tesis.eventos"
FALLIDOS = "tesis.fallidos"


def crear_evento(tipo, trabajo_id, actor, datos, correlacion=None):
    return {
        "id": str(uuid.uuid4()),
        "tipo": tipo,
        "fecha": datetime.now(timezone.utc).isoformat(),
        "correlacion_id": correlacion or str(uuid.uuid4()),
        "actor": actor,
        "trabajo_id": trabajo_id,
        "datos": datos,
    }


def _conectar():
    conexion = pika.BlockingConnection(pika.URLParameters(URL))
    canal = conexion.channel()
    canal.exchange_declare(EXCHANGE, exchange_type="topic", durable=True)
    canal.exchange_declare(FALLIDOS, exchange_type="fanout", durable=True)
    canal.queue_declare("eventos.fallidos", durable=True)
    canal.queue_bind("eventos.fallidos", FALLIDOS)
    return conexion, canal


# Patron Outbox
# El evento se guarda en la misma transaccion que el cambio y este hilo lo publica despues
def ciclo_outbox():
    from models.version import Outbox
    while True:
        try:
            conexion, canal = _conectar()
            canal.confirm_delivery()
            while True:
                with SessionLocal() as db:
                    pendientes = db.query(Outbox).filter(Outbox.enviado.is_(False)).order_by(Outbox.creado_en).limit(50).all()
                    for fila in pendientes:
                        canal.basic_publish(EXCHANGE, fila.tipo, fila.contenido.encode(),
                                            pika.BasicProperties(delivery_mode=2, content_type="application/json", message_id=fila.id))
                        fila.enviado = True
                        db.commit()
                conexion.process_data_events(time_limit=1)
        except Exception as error:
            print(f"Outbox en espera de RabbitMQ {type(error).__name__}")
            time.sleep(3)


# Consume eventos con reintento y cola de fallidos
def consumir(cola, claves, manejador):
    while True:
        try:
            conexion, canal = _conectar()
            canal.queue_declare(cola, durable=True, arguments={"x-dead-letter-exchange": FALLIDOS})
            for clave in claves:
                canal.queue_bind(cola, EXCHANGE, clave)
            canal.basic_qos(prefetch_count=1)
            print(f"Escuchando eventos en la cola {cola}")
            for metodo, _propiedades, cuerpo in canal.consume(cola):
                try:
                    manejador(json.loads(cuerpo))
                    canal.basic_ack(metodo.delivery_tag)
                except Exception as error:
                    print(f"Fallo al procesar {metodo.routing_key} {error}")
                    # Primer fallo se reintenta y el segundo va a la cola de fallidos
                    canal.basic_nack(metodo.delivery_tag, requeue=not metodo.redelivered)
        except Exception as error:
            print(f"Consumidor {cola} en espera de RabbitMQ {type(error).__name__}")
            time.sleep(3)


def en_segundo_plano(funcion, *argumentos):
    threading.Thread(target=funcion, args=argumentos, daemon=True).start()
