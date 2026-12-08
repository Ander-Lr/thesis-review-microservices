import amqp from "amqplib";
import { outbox } from "./database";

const URL = process.env.RABBITMQ_URL ?? "amqp://tesis:tesis_dev@localhost:5672";
export const EXCHANGE = "tesis.eventos";
const EXCHANGE_FALLIDOS = "tesis.fallidos";

export type Actor = { id: number | null; nombre: string };
export type Evento = {
    id: string;
    tipo: string;
    fecha: string;
    correlacion_id: string;
    actor: Actor;
    trabajo_id: number;
    datos: Record<string, unknown>;
};

let conexion: amqp.ChannelModel | null = null;
let canal: Promise<amqp.ConfirmChannel> | null = null;

// Todas las llamadas comparten una sola conexion
function obtenerCanal() {
    if (!canal) {
        canal = abrirCanal().catch((error) => {
            canal = null;
            throw error;
        });
    }
    return canal;
}

async function abrirCanal() {
    conexion = await amqp.connect(URL);
    conexion.on("close", () => {
        conexion = null;
        canal = null;
    });
    conexion.on("error", () => {});
    const nuevo = await conexion.createConfirmChannel();
    await nuevo.assertExchange(EXCHANGE, "topic", { durable: true });
    await nuevo.assertExchange(EXCHANGE_FALLIDOS, "fanout", { durable: true });
    await nuevo.assertQueue("eventos.fallidos", { durable: true });
    await nuevo.bindQueue("eventos.fallidos", EXCHANGE_FALLIDOS, "");
    return nuevo;
}

export function crearEvento(tipo: string, trabajoId: number, actor: Actor, datos: Record<string, unknown>, correlacion?: string): Evento {
    return {
        id: crypto.randomUUID(),
        tipo,
        fecha: new Date().toISOString(),
        correlacion_id: correlacion ?? crypto.randomUUID(),
        actor,
        trabajo_id: trabajoId,
        datos,
    };
}

// Patron Outbox
// El evento se guarda junto al cambio y luego se publica
// Si RabbitMQ esta caido el evento espera en la coleccion y no se pierde
export async function guardarEvento(evento: Evento) {
    await outbox.insertOne({ _id: evento.id as any, tipo: evento.tipo, contenido: evento, enviado: false, creado_en: new Date() });
}

export async function publicarPendientes() {
    const pendientes = await outbox.find({ enviado: false }).sort({ creado_en: 1 }).limit(50).toArray();
    if (pendientes.length === 0) return;
    const c = await obtenerCanal();
    for (const fila of pendientes) {
        c.publish(EXCHANGE, fila.tipo, Buffer.from(JSON.stringify(fila.contenido)), { persistent: true, contentType: "application/json", messageId: String(fila._id) });
        await c.waitForConfirms();
        await outbox.updateOne({ _id: fila._id }, { $set: { enviado: true } });
    }
}

export function iniciarOutbox() {
    setInterval(() => {
        publicarPendientes().catch(() => console.log("RabbitMQ no disponible, los eventos quedan en espera"));
    }, 1000);
}

// Consume eventos con reintento y cola de fallidos
export async function consumir(cola: string, claves: string[], manejador: (evento: Evento) => Promise<void>) {
    const iniciar = async () => {
        try {
            const c = await obtenerCanal();
            await c.assertQueue(cola, { durable: true, arguments: { "x-dead-letter-exchange": EXCHANGE_FALLIDOS } });
            for (const clave of claves) await c.bindQueue(cola, EXCHANGE, clave);
            await c.prefetch(10);
            await c.consume(cola, async (mensaje) => {
                if (!mensaje) return;
                try {
                    await manejador(JSON.parse(mensaje.content.toString()));
                    c.ack(mensaje);
                } catch (error) {
                    console.log(`Fallo al procesar ${mensaje.fields.routingKey}`, error);
                    // Primer fallo se reintenta y el segundo va a la cola de fallidos
                    c.nack(mensaje, false, !mensaje.fields.redelivered);
                }
            });
            conexion?.once("close", () => setTimeout(iniciar, 3000));
            console.log(`Escuchando eventos en la cola ${cola}`);
        } catch {
            setTimeout(iniciar, 3000);
        }
    };
    await iniciar();
}
