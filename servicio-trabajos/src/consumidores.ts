import { db } from "./config/database";
import { ErrorNegocio } from "./config/circuito";
import { consumir, type Evento } from "./config/eventos";
import { cambiarEstado } from "./controllers/trabajo.controller";

const SISTEMA = { id: null, nombre: "Sistema" };

// Cada evento se procesa una sola vez aunque RabbitMQ lo entregue dos veces
async function marcarProcesado(id: string) {
    const filas = await db`INSERT INTO eventos_procesados (id) VALUES (${id}) ON CONFLICT DO NOTHING RETURNING id`;
    return filas.length > 0;
}

async function mover(evento: Evento, hacia: string, motivo: string, extra: Record<string, unknown> = {}) {
    try {
        await cambiarEstado(evento.trabajo_id, hacia, ["sistema"], SISTEMA, motivo, extra, evento.correlacion_id);
        console.log(`Trabajo ${evento.trabajo_id} pasó a ${hacia} por ${evento.tipo}`);
    } catch (error) {
        if (error instanceof ErrorNegocio) {
            console.log(`Evento ${evento.tipo} ignorado para el trabajo ${evento.trabajo_id} ${error.message}`);
            return;
        }
        throw error;
    }
}

async function manejar(evento: Evento) {
    if (!(await marcarProcesado(evento.id))) return;
    try {
        const datos = evento.datos as Record<string, any>;
        if (evento.tipo === "version.cargada") {
            await mover(evento, "en_revision_tutor", `Versión ${datos.numero} cargada`);
        }
        if (evento.tipo === "dictamen.emitido") {
            if (datos.autor_rol === "tutor") {
                // Paso 1 de la Saga de version final
                const hacia = datos.resultado === "aprobado" ? "version_final" : "en_desarrollo";
                await mover(evento, hacia, `Dictamen del tutor ${datos.resultado}`, { version_id: datos.version_id });
            } else if (datos.autor_rol === "oponente" && datos.resultado !== "aprobado") {
                await mover(evento, "en_desarrollo", `Dictamen del oponente ${datos.resultado}`);
            }
        }
        if (evento.tipo === "version.final_rechazada") {
            // Accion de compensacion de la Saga
            await mover(evento, "en_desarrollo", `Versión final rechazada ${datos.motivo}`);
        }
    } catch (error) {
        // Si fallo la infraestructura se libera la marca para reintentar
        await db`DELETE FROM eventos_procesados WHERE id = ${evento.id}`;
        throw error;
    }
}

export function iniciarConsumidores() {
    return consumir("trabajos.eventos", ["version.cargada", "dictamen.emitido", "version.final_rechazada"], manejar);
}
