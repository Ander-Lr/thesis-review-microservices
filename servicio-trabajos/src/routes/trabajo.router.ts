import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { ErrorNegocio } from "../config/circuito";
import { autenticar } from "../config/seguridad";
import { esComponente, RUBRICA } from "../dominio/calificacion";
import { siguientesEstados } from "../dominio/ciclo_vida";
import { mismaSeleccion, proponerRevisores, REVISORES_POR_TRABAJO } from "../dominio/revisores";
import * as ctrl from "../controllers/trabajo.controller";
import { listarAreas, perfilesDocentes } from "../controllers/academico.client";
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

async function validarArea(token: string, area: string) {
    const areas = await listarAreas(token);
    if (!areas.some((a) => a.codigo === area)) throw new ErrorNegocio(400, "El área de conocimiento no existe");
}

// Candidatos ordenados por afinidad con el área y por carga; se recalcula en el servidor al confirmar
async function candidatosDe(request: FastifyRequest, trabajo: ctrl.Trabajo) {
    if (!trabajo.area) throw new ErrorNegocio(409, "Primero asigne el área de conocimiento del trabajo");
    const [docentes, perfiles, cargas] = await Promise.all([
        buscarPersonas(request.usuario.token, "docente"),
        perfilesDocentes(request.usuario.token),
        ctrl.cargasDeRevisores(),
    ]);
    return proponerRevisores({ area: trabajo.area, docentes, perfiles, cargas, excluidos: ctrl.excluidosDeRevision(trabajo) });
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

    app.post<{ Body: { titulo: string; periodo: string; nrc?: string; area: string; estudiantes: number[] } }>("/trabajos", {
        schema: {
            body: {
                type: "object",
                required: ["titulo", "periodo", "area", "estudiantes"],
                additionalProperties: false,
                properties: {
                    titulo: { type: "string", minLength: 10, maxLength: 300 },
                    periodo: { type: "string", minLength: 2, maxLength: 20 },
                    nrc: { type: "string", maxLength: 20 },
                    area: { type: "string", minLength: 1, maxLength: 10 },
                    estudiantes: { type: "array", minItems: 1, maxItems: 2, uniqueItems: true, items: { type: "integer" } },
                },
            },
        },
    }, async (request, reply) => {
        exigirDirector(request);
        await validarArea(request.usuario.token, request.body.area);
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
                    rol: { type: "string", enum: ["tutor", "oponente"] },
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

    app.put<ConId & { Body: { area: string } }>("/trabajos/:id/area", {
        schema: {
            body: {
                type: "object",
                required: ["area"],
                additionalProperties: false,
                properties: { area: { type: "string", minLength: 1, maxLength: 10 } },
            },
        },
    }, async (request) => {
        exigirDirector(request);
        const { trabajo } = await cargarTrabajo(request);
        await validarArea(request.usuario.token, request.body.area);
        return ctrl.cambiarArea(trabajo, request.body.area, request.usuario, correlacion(request));
    });

    // Propuesta automatica: el director ve a los candidatos con sus titulos y carga antes de aceptar
    app.get<ConId>("/trabajos/:id/revisores/candidatos", async (request) => {
        exigirDirector(request);
        const { trabajo } = await cargarTrabajo(request);
        const candidatos = await candidatosDe(request, trabajo);
        const propuestos = candidatos.filter((c) => c.propuesto).length;
        return {
            area: trabajo.area,
            requeridos: REVISORES_POR_TRABAJO,
            candidatos,
            aviso: propuestos < REVISORES_POR_TRABAJO
                ? `Solo ${propuestos} docente(s) tienen esta área; elija al resto según su criterio y explique el motivo`
                : null,
        };
    });

    app.post<ConId & { Body: { docentes: number[]; motivo?: string } }>("/trabajos/:id/revisores", {
        schema: {
            body: {
                type: "object",
                required: ["docentes"],
                additionalProperties: false,
                properties: {
                    docentes: { type: "array", minItems: REVISORES_POR_TRABAJO, maxItems: REVISORES_POR_TRABAJO, uniqueItems: true, items: { type: "integer" } },
                    motivo: { type: "string", maxLength: 500 },
                },
            },
        },
    }, async (request, reply) => {
        exigirDirector(request);
        const { trabajo } = await cargarTrabajo(request);
        const candidatos = await candidatosDe(request, trabajo);
        const elegidos = request.body.docentes.map((id) => candidatos.find((c) => c.docente_id === id));
        if (elegidos.some((c) => !c)) throw new ErrorNegocio(400, "Algún docente no puede revisar este trabajo");
        const propuesta = candidatos.filter((c) => c.propuesto).map((c) => c.docente_id);
        const segunPropuesta = mismaSeleccion(request.body.docentes, propuesta);
        const motivo = request.body.motivo?.trim() || null;
        // Apartarse de la propuesta es valido, pero queda justificado en la auditoria
        if (!segunPropuesta && !motivo) throw new ErrorNegocio(400, "Explique por qué cambia la propuesta automática");
        const revisores = elegidos.map((c) => ({ id: c!.docente_id, nombre: c!.nombre, correo: c!.correo, tipo: "docente" }));
        return reply.code(201).send(await ctrl.asignarRevisores(trabajo, revisores, segunPropuesta, motivo, request.usuario, correlacion(request)));
    });

    // Rúbrica UIC: el tutor califica el escrito y cada revisor la exposición oral
    app.get<ConId>("/trabajos/:id/calificacion", async (request) => {
        const { trabajo, roles } = await cargarTrabajo(request);
        return ctrl.vistaCalificacion(trabajo, roles, request.usuario);
    });

    app.put<ConId & { Params: { componente: string }; Body: { puntajes: Record<string, number>; observacion?: string } }>(
        "/trabajos/:id/calificacion/:componente", {
            schema: {
                body: {
                    type: "object",
                    required: ["puntajes"],
                    additionalProperties: false,
                    properties: {
                        puntajes: { type: "object", maxProperties: 10, additionalProperties: { type: "number" } },
                        observacion: { type: "string", maxLength: 1000 },
                    },
                },
            },
        }, async (request) => {
            const { componente } = request.params;
            if (!esComponente(componente)) throw new ErrorNegocio(404, "Componente de la rúbrica desconocido");
            const { trabajo, roles } = await cargarTrabajo(request);
            if (!roles.includes(RUBRICA[componente].rol)) {
                throw new ErrorNegocio(403, componente === "escrito" ? "Solo el tutor califica el trabajo escrito" : "Solo los revisores califican la exposición oral");
            }
            await ctrl.registrarCalificacion(trabajo, componente, request.body.puntajes, request.body.observacion?.trim() || null,
                request.usuario, correlacion(request));
            return ctrl.vistaCalificacion(trabajo, roles, request.usuario);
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
