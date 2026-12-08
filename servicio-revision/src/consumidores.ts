import { consumir, type Evento } from "./config/eventos";
import { dictamenes, observaciones, procesados } from "./config/database";

// Cada evento se procesa una sola vez aunque RabbitMQ lo entregue dos veces
async function marcarProcesado(id: string) {
    const resultado = await procesados.updateOne({ _id: id as any }, { $setOnInsert: { fecha: new Date() } }, { upsert: true });
    return resultado.upsertedCount > 0;
}

async function manejar(evento: Evento) {
    if (!(await marcarProcesado(evento.id))) return;
    const datos = evento.datos as Record<string, any>;

    if (evento.tipo === "version.cargada") {
        // Traslada las observaciones pendientes a la nueva version
        // Su ubicacion exacta queda por confirmar porque el texto pudo cambiar
        const resultado = await observaciones.updateMany(
            { trabajo_id: evento.trabajo_id, estado: { $in: ["abierta", "reabierta"] } },
            { $set: { version_vigente: datos.numero, ubicacion: "por_confirmar" } },
        );
        console.log(`${resultado.modifiedCount} observaciones trasladadas a la versión ${datos.numero}`);
    }

    if (evento.tipo === "version.final_rechazada") {
        // Compensacion de la Saga el dictamen aprobado queda anulado
        await dictamenes.updateMany(
            { trabajo_id: evento.trabajo_id, version_id: datos.version_id, resultado: "aprobado", estado: "vigente" },
            { $set: { estado: "anulado", motivo_anulacion: datos.motivo } },
        );
        console.log(`Dictamen anulado en el trabajo ${evento.trabajo_id} por ${datos.motivo}`);
    }
}

export function iniciarConsumidores() {
    return consumir("revision.eventos", ["version.cargada", "version.final_rechazada"], manejar);
}
