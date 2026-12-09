import type { FastifyInstance } from "fastify";
import { autenticar } from "../config/seguridad";
import * as ctrl from "../controllers/notificacion.controller";

export async function notificacionRouter(app: FastifyInstance) {
    app.addHook("preHandler", autenticar);

    app.get("/notificaciones", async (request) => {
        const lista = await ctrl.listar(request.usuario.id);
        return { no_leidas: lista.filter((n: any) => !n.leida).length, notificaciones: lista };
    });

    app.patch<{ Params: { id: string } }>("/notificaciones/:id/leida", async (request, reply) => {
        const ok = await ctrl.marcarLeida(Number(request.params.id), request.usuario.id);
        if (!ok) return reply.code(404).send({ mensaje: "Notificación no encontrada" });
        return { mensaje: "Notificación leída" };
    });

    app.get("/notificaciones/preferencias", async (request) => ctrl.obtenerPreferencia(request.usuario.id));

    app.put<{ Body: { modo: string } }>("/notificaciones/preferencias", {
        schema: {
            body: {
                type: "object",
                required: ["modo"],
                additionalProperties: false,
                properties: { modo: { type: "string", enum: ["inmediato", "resumen_diario"] } },
            },
        },
    }, async (request) => ctrl.guardarPreferencia(request.usuario.id, request.body.modo));
}
