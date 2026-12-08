import { MongoClient } from "mongodb";

// Las observaciones con sus hilos de respuesta encajan bien en documentos NoSQL
const cliente = new MongoClient(process.env.MONGODB_URL ?? "mongodb://revision:revision_dev@localhost:27017/revision");
export const db = cliente.db();
export const observaciones = db.collection("observaciones");
export const dictamenes = db.collection("dictamenes");
export const outbox = db.collection("outbox");
export const procesados = db.collection("eventos_procesados");

export async function conectar() {
    await cliente.connect();
    await observaciones.createIndex({ trabajo_id: 1, version_id: 1 });
    await dictamenes.createIndex({ trabajo_id: 1 });
    await outbox.createIndex({ enviado: 1, creado_en: 1 });
}
