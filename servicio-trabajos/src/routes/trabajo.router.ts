import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { ErrorNegocio } from "../config/circuito";
import { autenticar } from "../config/seguridad";
import { siguientesEstados } from "../dominio/ciclo_vida";
import * as ctrl from "../controllers/trabajo.controller";
import { buscarPersonas } from "../controllers/identidad.client";
import { ejecutarGraphql } from "../graphql/busqueda";

type ConId = { Params: { id: string } };

const correlacion = (request: FastifyRequest) => request.headers["x-correlation-id"] as string | undefined;

// Carga el trabajo y verifica que el usuario participe en el
async function cargarTrabajo(request: FastifyRequest<ConId>) {
    const id = Number(request.params.id);
    if (!Number.isInteger(id) || id <= 0) throw new ErrorNegocio(400, "Identificador inválido");
    const trabajo = await ctrl.obtener(id);
    if (!trabajo) throw new ErrorNegocio(404, "Trabajo no encontrado");
    const roles = ctrl.rolesEnTrabajo(trabajo, request.usuario);
    if (roles.length === 0) throw new ErrorNegocio(403, "No participa en este trabajo");
    return { trabajo, roles };
}

function exigirDirector(request: FastifyRequest) {
    if (!request.usuario.roles.includes("director_carrera") || request.usuario.carrera_id === null) {
        throw new ErrorNegocio(403, "Solo el director de carrera puede hacer esta acción");
    }
}

export async function trabajoRouter(app: FastifyInstance) {
    app.addHook("preHandler", autenticar);

    app.get<{ Querystring: ctrl.Filtros }>("/trabajos", async (request) => {
        return ctrl.listar(request.usuario, request.query);
    });

    app.post<{ Body: { titulo: string; periodo: string; nrc?: string; estudiantes: number[] } }>("/trabajos", {
        schema: {
            body: {
                type: "object",
                required: ["titulo", "periodo", "estudiantes"],
                additionalProperties: false,
                properties: {
                    titulo: { type: "string", minLength: 10, maxLength: 300 },
                    periodo: { type: "string", minLength: 2, maxLength: 20 },
                    nrc: { type: "string", maxLength: 20 },
                    estudiantes: { type: "array", minItems: 1, maxItems: 2, uniqueItems: true, items: { type: "integer" } },
                },
            },
        },
    }, async (request, reply) => {
        exigirDirector(request);
        const disponibles = await buscarPersonas(request.usuario.token, "estudiante");
        const estudiantes = request.body.estudiantes.map((id) => disponibles.find((p) => p.id === id));
        if (estudiantes.some((e) => !e)) throw new ErrorNegocio(400, "Algún estudiante no pertenece a la carrera");
        const trabajo = await ctrl.crear(request.usuario, request.body, estudiantes as any, correlacion(request));
        return reply.code(201).send(trabajo);
    });

    app.post<{ Body: { query: string; variables?: Record<string, unknown> } }>("/trabajos/graphql", {
        schema: {
            body: {
                type: "object",
                required: ["query"],
                properties: { query: { type: "string", maxLength: 2000 }, variables: { type: "object" } },
            },
        },
    }, async (request) => ejecutarGraphql(request.usuario, request.body.query, request.body.variables));

    app.get<ConId>("/trabajos/:id", async (request) => {
        const { trabajo, roles } = await cargarTrabajo(request);
        return { ...trabajo, mis_roles: roles, siguientes_estados: siguientesEstados(trabajo.estado, roles) };
    });

    // Consulta que usan los otros microservicios para autorizar con el token del usuario
    app.get<ConId>("/trabajos/:id/participantes", async (request) => {
        const { trabajo, roles } = await cargarTrabajo(request);
        return {
            id: trabajo.id,
            titulo: trabajo.titulo,
            carrera_id: trabajo.carrera_id,
            estado: trabajo.estado,
            estudiantes: trabajo.estudiantes,
            asignaciones: trabajo.asignaciones,
            mis_roles: roles,
        };
    });

    app.get<ConId>("/trabajos/:id/asignaciones", async (request) => {
        const { trabajo } = await cargarTrabajo(request);
        return ctrl.historialAsignaciones(trabajo.id);
    });

    app.post<ConId & { Body: { rol: string; docente_id: number } }>("/trabajos/:id/asignaciones", {
        schema: {
            body: {
                type: "object",
                required: ["rol", "docente_id"],
                additionalProperties: false,
                properties: {
                    rol: { type: "string", enum: ["tutor", "oponente", "tribunal"] },
                    docente_id: { type: "integer" },
                },
            },
        },
    }, async (request, reply) => {
        exigirDirector(request);
        const { trabajo } = await cargarTrabajo(request);
        const docentes = await buscarPersonas(request.usuario.token, "docente");
        const docente = docentes.find((d) => d.id === request.body.docente_id);
        if (!docente) throw new ErrorNegocio(400, "El docente no pertenece a la carrera");
        return reply.code(201).send(await ctrl.asignar(trabajo, request.body.rol, docente, request.usuario, correlacion(request)));
    });

    app.get<ConId>("/trabajos/:id/transiciones", async (request) => {
        const { trabajo } = await cargarTrabajo(request);
        return ctrl.historialTransiciones(trabajo.id);
    });

    app.post<ConId & { Body: { hacia: string; motivo?: string } }>("/trabajos/:id/transiciones", {
        schema: {
            body: {
                type: "object",
                required: ["hacia"],
                additionalProperties: false,
                properties: { hacia: { type: "string", maxLength: 30 }, motivo: { type: "string", maxLength: 500 } },
            },
        },
    }, async (request) => {
        const { trabajo, roles } = await cargarTrabajo(request);
        return ctrl.cambiarEstado(trabajo.id, request.body.hacia, roles, request.usuario,
            request.body.motivo ?? null, {}, correlacion(request));
    });
}

export function manejarErrores(error: any, request: FastifyRequest, reply: FastifyReply) {
    if (error instanceof ErrorNegocio) return reply.code(error.status).send({ mensaje: error.message });
    if (error?.name === "ServicioNoDisponible" || error?.constructor?.name === "ServicioNoDisponible") {
        return reply.code(503).send({ mensaje: error.message });
    }
    if (error?.validation) return reply.code(400).send({ mensaje: "Datos inválidos", detalle: error.message });
    request.log.error(error);
    return reply.code(500).send({ mensaje: "Error interno del servicio de trabajos" });
}
