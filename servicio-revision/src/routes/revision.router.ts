import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { ErrorNegocio } from "../config/circuito";
import { autenticar } from "../config/seguridad";
import * as ctrl from "../controllers/revision.controller";
import { informeHtml } from "../controllers/informe";
import { RESULTADOS, SEVERIDADES, TIPOS } from "../controllers/reglas";
import { participantes } from "../controllers/trabajos.client";

type ConId = { Params: { id: string } };
const correlacion = (request: FastifyRequest) => request.headers["x-correlation-id"] as string | undefined;

function numeroTrabajo(valor: unknown) {
    const id = Number(valor);
    if (!Number.isInteger(id) || id <= 0) throw new ErrorNegocio(400, "Indique el trabajo");
    return id;
}

// Autoriza con el servicio de trabajos usando la observacion para saber de que trabajo es
async function trabajoDeObservacion(request: FastifyRequest<ConId>) {
    const obs = await ctrl.obtenerObservacion(request.params.id);
    return participantes(obs.trabajo_id, request.usuario);
}

const esquemaObservacion = {
    type: "object",
    required: ["trabajo_id", "version_id", "version_numero", "ancla", "tipo", "severidad", "descripcion"],
    additionalProperties: false,
    properties: {
        trabajo_id: { type: "integer" },
        version_id: { type: "integer" },
        version_numero: { type: "integer" },
        ancla: {
            type: "object",
            required: ["tipo"],
            additionalProperties: false,
            properties: {
                tipo: { type: "string", enum: ["texto", "pagina", "linea"] },
                parrafo: { type: "integer", minimum: 0 },
                texto: { type: "string", maxLength: 2000 },
                pagina: { type: "integer", minimum: 1 },
                linea: { type: "integer", minimum: 1 },
                archivo: { type: "string", maxLength: 200 },
            },
        },
        tipo: { type: "string", enum: [...TIPOS] },
        severidad: { type: "string", enum: [...SEVERIDADES] },
        descripcion: { type: "string", minLength: 3, maxLength: 4000 },
        visibilidad: { type: "string", enum: ["todos", "docentes"] },
        propuesta: {
            type: "object",
            required: ["original", "sugerido"],
            additionalProperties: false,
            properties: { original: { type: "string", maxLength: 2000 }, sugerido: { type: "string", maxLength: 2000 } },
        },
    },
};

export async function revisionRouter(app: FastifyInstance) {
    app.addHook("preHandler", autenticar);

    app.post<{ Body: ctrl.NuevaObservacion }>("/revisiones/observaciones", { schema: { body: esquemaObservacion } }, async (request, reply) => {
        const trabajo = await participantes(request.body.trabajo_id, request.usuario);
        return reply.code(201).send(await ctrl.crear(request.body, trabajo, request.usuario, correlacion(request)));
    });

    app.get<{ Querystring: { trabajo_id: string; version_id?: string; estado?: string } }>("/revisiones/observaciones", async (request) => {
        const trabajo = await participantes(numeroTrabajo(request.query.trabajo_id), request.usuario);
        return ctrl.listar(trabajo, request.query);
    });

    app.post<ConId & { Body: { texto: string } }>("/revisiones/observaciones/:id/respuestas", {
        schema: { body: { type: "object", required: ["texto"], additionalProperties: false, properties: { texto: { type: "string", minLength: 1, maxLength: 4000 } } } },
    }, async (request, reply) => {
        const trabajo = await trabajoDeObservacion(request);
        return reply.code(201).send(await ctrl.responder(request.params.id, request.body.texto, trabajo, request.usuario, correlacion(request)));
    });

    app.patch<ConId & { Body: { estado: string; version_numero?: number } }>("/revisiones/observaciones/:id/estado", {
        schema: {
            body: {
                type: "object",
                required: ["estado"],
                additionalProperties: false,
                properties: { estado: { type: "string", enum: ["atendida", "verificada", "reabierta"] }, version_numero: { type: "integer", minimum: 1 } },
            },
        },
    }, async (request) => {
        const trabajo = await trabajoDeObservacion(request);
        return ctrl.cambiarEstado(request.params.id, request.body.estado, request.body.version_numero, trabajo, request.usuario, correlacion(request));
    });

    app.patch<ConId & { Body: { decision: string } }>("/revisiones/observaciones/:id/propuesta", {
        schema: { body: { type: "object", required: ["decision"], additionalProperties: false, properties: { decision: { type: "string", enum: ["aceptada", "rechazada"] } } } },
    }, async (request) => {
        const trabajo = await trabajoDeObservacion(request);
        return ctrl.decidirPropuesta(request.params.id, request.body.decision, trabajo, request.usuario);
    });

    app.post<{ Body: ctrl.NuevoDictamen }>("/revisiones/dictamenes", {
        schema: {
            body: {
                type: "object",
                required: ["trabajo_id", "version_id", "version_numero", "resultado", "comentario"],
                additionalProperties: false,
                properties: {
                    trabajo_id: { type: "integer" },
                    version_id: { type: "integer" },
                    version_numero: { type: "integer" },
                    resultado: { type: "string", enum: [...RESULTADOS] },
                    comentario: { type: "string", maxLength: 4000 },
                    lista_verificacion: {
                        type: "object",
                        additionalProperties: false,
                        properties: { formato: { type: "boolean" }, citacion: { type: "boolean" }, etica: { type: "boolean" } },
                    },
                },
            },
        },
    }, async (request, reply) => {
        const trabajo = await participantes(request.body.trabajo_id, request.usuario);
        return reply.code(201).send(await ctrl.emitirDictamen(request.body, trabajo, request.usuario, correlacion(request)));
    });

    app.get<{ Querystring: { trabajo_id: string } }>("/revisiones/dictamenes", async (request) => {
        const trabajo = await participantes(numeroTrabajo(request.query.trabajo_id), request.usuario);
        return ctrl.listarDictamenes(trabajo.id);
    });

    app.get<ConId>("/revisiones/dictamenes/:id/informe", async (request, reply) => {
        const { dictamenes } = await import("../config/database");
        const dictamen = await dictamenes.findOne({ _id: ctrl.aObjectId(request.params.id) });
        if (!dictamen) throw new ErrorNegocio(404, "Dictamen no encontrado");
        const trabajo = await participantes(dictamen.trabajo_id, request.usuario);
        const lista = await ctrl.listar(trabajo, { version_id: String(dictamen.version_id) });
        return reply
            .header("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'")
            .type("text/html; charset=utf-8")
            .send(informeHtml(trabajo, dictamen, lista));
    });

    app.get("/revisiones/pendientes", async (request) => ctrl.pendientesDe(request.usuario));
}

export function manejarErrores(error: any, request: FastifyRequest, reply: FastifyReply) {
    if (error instanceof ErrorNegocio) return reply.code(error.status).send({ mensaje: error.message });
    if (error?.constructor?.name === "ServicioNoDisponible") return reply.code(503).send({ mensaje: error.message });
    if (error?.validation) return reply.code(400).send({ mensaje: "Datos inválidos", detalle: error.message });
    request.log.error(error);
    return reply.code(500).send({ mensaje: "Error interno del servicio de revisión" });
}
