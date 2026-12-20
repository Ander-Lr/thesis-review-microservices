import { db } from "../config/database";
import { ErrorNegocio } from "../config/circuito";
import { crearEvento, type Actor } from "../config/eventos";
import type { Usuario } from "../config/seguridad";
import { ESTADOS_PARA_CALIFICAR, notaDe, RUBRICA, resumir, type Componente, type Registro } from "../dominio/calificacion";
import { ESTADOS_CON_ACTA, motivoEquipoFijo, requisitoPendiente, validarTransicion } from "../dominio/ciclo_vida";
import { ESTADOS_CON_REVISORES, REVISORES_POR_TRABAJO } from "../dominio/revisores";
import type { Persona } from "./identidad.client";

export type Trabajo = {
    id: number;
    titulo: string;
    carrera_id: number;
    periodo: string;
    nrc: string | null;
    area: string | null;
    estado: string;
    creado_en: string;
    estudiantes: { id: number; nombre: string; correo: string }[];
    asignaciones: { id: number; rol: string; docente_id: number; docente_nombre: string; docente_correo: string }[];
};

const ESTADOS_BIBLIOTECA = ["expediente_enviado", "publicado"];

// Carga estudiantes y asignaciones vigentes de varios trabajos con dos consultas
async function completar(filas: any[]): Promise<Trabajo[]> {
    if (filas.length === 0) return [];
    const ids = filas.map((f) => f.id);
    const estudiantes = await db`SELECT trabajo_id, usuario_id AS id, nombre, correo FROM estudiantes_trabajo WHERE trabajo_id IN ${db(ids)}`;
    const asignaciones = await db`SELECT id, trabajo_id, rol, docente_id, docente_nombre, docente_correo FROM asignaciones WHERE vigente = true AND trabajo_id IN ${db(ids)}`;
    return filas.map((f) => ({
        ...f,
        estudiantes: estudiantes.filter((e: any) => e.trabajo_id === f.id).map(({ trabajo_id, ...e }: any) => e),
        asignaciones: asignaciones.filter((a: any) => a.trabajo_id === f.id).map(({ trabajo_id, ...a }: any) => a),
    }));
}

export async function obtener(id: number): Promise<Trabajo | null> {
    const filas = await db`SELECT * FROM trabajos WHERE id = ${id}`;
    const [trabajo] = await completar(filas);
    return trabajo ?? null;
}

// Roles que la persona tiene sobre un trabajo concreto
// Combina el rol en la carrera con las asignaciones del trabajo
export function rolesEnTrabajo(trabajo: Trabajo, usuario: Usuario): string[] {
    const roles = new Set<string>();
    if (usuario.carrera_id === trabajo.carrera_id) {
        if (usuario.roles.includes("director_carrera")) roles.add("director_carrera");
        if (trabajo.estudiantes.some((e) => e.id === usuario.id)) roles.add("estudiante");
        for (const asignacion of trabajo.asignaciones) {
            if (asignacion.docente_id === usuario.id) roles.add(asignacion.rol);
        }
    }
    if (usuario.roles.includes("biblioteca") && ESTADOS_BIBLIOTECA.includes(trabajo.estado)) roles.add("biblioteca");
    return [...roles];
}

export type Filtros = { estado?: string; titulo?: string; periodo?: string; estudiante?: string; tutor?: string; area?: string };

const contiene = (texto: string, buscado?: string) => !buscado || texto.toLowerCase().includes(buscado.toLowerCase());

export async function listar(usuario: Usuario, filtros: Filtros): Promise<Trabajo[]> {
    const filas = usuario.carrera_id === null
        ? await db`SELECT * FROM trabajos WHERE estado IN ${db(ESTADOS_BIBLIOTECA)} ORDER BY id DESC`
        : await db`SELECT * FROM trabajos WHERE carrera_id = ${usuario.carrera_id} ORDER BY id DESC`;
    const trabajos = await completar(filas);
    return trabajos
        .filter((t) => rolesEnTrabajo(t, usuario).length > 0)
        .filter((t) => !filtros.estado || t.estado === filtros.estado)
        .filter((t) => !filtros.periodo || t.periodo === filtros.periodo)
        .filter((t) => !filtros.area || t.area === filtros.area)
        .filter((t) => contiene(t.titulo, filtros.titulo))
        .filter((t) => !filtros.estudiante || t.estudiantes.some((e) => contiene(e.nombre, filtros.estudiante)))
        .filter((t) => !filtros.tutor || t.asignaciones.some((a) => a.rol === "tutor" && contiene(a.docente_nombre, filtros.tutor)));
}

function guardarEvento(tx: any, tipo: string, trabajoId: number, actor: Actor, datos: Record<string, unknown>, correlacion?: string) {
    const evento = crearEvento(tipo, trabajoId, actor, datos, correlacion);
    return tx`INSERT INTO outbox (id, tipo, contenido) VALUES (${evento.id}, ${tipo}, ${JSON.stringify(evento)}::jsonb)`;
}

export type NuevoTrabajo = { titulo: string; periodo: string; nrc?: string; area: string };

export async function crear(usuario: Usuario, datos: NuevoTrabajo, estudiantes: Persona[], correlacion?: string) {
    const id = await db.begin(async (tx) => {
        const [fila] = await tx`
            INSERT INTO trabajos (titulo, carrera_id, periodo, nrc, area)
            VALUES (${datos.titulo}, ${usuario.carrera_id}, ${datos.periodo}, ${datos.nrc ?? null}, ${datos.area})
            RETURNING id`;
        for (const e of estudiantes) {
            await tx`INSERT INTO estudiantes_trabajo (trabajo_id, usuario_id, nombre, correo) VALUES (${fila.id}, ${e.id}, ${e.nombre}, ${e.correo})`;
        }
        await tx`INSERT INTO transiciones (trabajo_id, desde, hacia, usuario_id, usuario_nombre, motivo)
                 VALUES (${fila.id}, 'perfil_aprobado', 'perfil_aprobado', ${usuario.id}, ${usuario.nombre}, 'Trabajo creado al aprobarse el perfil')`;
        await guardarEvento(tx, "trabajo.creado", fila.id, usuario, {
            titulo: datos.titulo,
            carrera_id: usuario.carrera_id,
            area: datos.area,
            estudiantes: estudiantes.map(({ id, nombre, correo }) => ({ id, nombre, correo })),
        }, correlacion);
        return fila.id as number;
    });
    return obtener(id);
}

function exigirEquipoAbierto(trabajo: Trabajo) {
    const motivo = motivoEquipoFijo(trabajo.estado);
    if (motivo) throw new ErrorNegocio(409, motivo);
}

export async function asignar(trabajo: Trabajo, rol: string, docente: Persona, usuario: Usuario, correlacion?: string) {
    exigirEquipoAbierto(trabajo);
    if (trabajo.estudiantes.some((e) => e.id === docente.id)) {
        throw new ErrorNegocio(400, "Un estudiante del trabajo no puede ser su evaluador");
    }
    const otros = trabajo.asignaciones.filter((a) => a.rol !== rol && a.docente_id === docente.id);
    if (otros.length > 0) {
        throw new ErrorNegocio(400, `El docente ya es ${otros[0]!.rol} de este trabajo`);
    }
    await db.begin(async (tx) => {
        // La asignacion anterior queda en el historial como no vigente
        await tx`UPDATE asignaciones SET vigente = false WHERE trabajo_id = ${trabajo.id} AND rol = ${rol} AND vigente = true`;
        await tx`INSERT INTO asignaciones (trabajo_id, rol, docente_id, docente_nombre, docente_correo, asignado_por)
                 VALUES (${trabajo.id}, ${rol}, ${docente.id}, ${docente.nombre}, ${docente.correo}, ${usuario.id})`;
        await guardarEvento(tx, "trabajo.asignacion_registrada", trabajo.id, usuario, {
            rol,
            docente: { id: docente.id, nombre: docente.nombre, correo: docente.correo },
        }, correlacion);
    });
    return obtener(trabajo.id);
}

export async function historialAsignaciones(trabajoId: number) {
    return db`SELECT * FROM asignaciones WHERE trabajo_id = ${trabajoId} ORDER BY fecha DESC`;
}

export async function historialTransiciones(trabajoId: number) {
    return db`SELECT * FROM transiciones WHERE trabajo_id = ${trabajoId} ORDER BY fecha DESC, id DESC`;
}

// Cambia el estado dentro de una transaccion con bloqueo de fila
export async function cambiarEstado(trabajoId: number, hacia: string, roles: string[], actor: Actor,
                                    motivo: string | null, extra: Record<string, unknown> = {}, correlacion?: string) {
    await db.begin(async (tx) => {
        const [fila] = await tx`SELECT estado FROM trabajos WHERE id = ${trabajoId} FOR UPDATE`;
        if (!fila) throw new ErrorNegocio(404, "Trabajo no encontrado");
        const error = validarTransicion(fila.estado, hacia, roles);
        if (error) throw new ErrorNegocio(409, error);
        const [{ total }] = await tx`SELECT count(*)::int AS total FROM asignaciones WHERE trabajo_id = ${trabajoId} AND rol = 'revisor' AND vigente = true`;
        const resumen = hacia === "calificado" ? await resumenDe(tx, trabajoId) : null;
        const pendiente = requisitoPendiente(hacia, { revisores: total, calificacionCompleta: resumen?.completa });
        if (pendiente) throw new ErrorNegocio(409, pendiente);
        if (resumen) extra = { ...extra, nota_final: resumen.final };
        await tx`UPDATE trabajos SET estado = ${hacia} WHERE id = ${trabajoId}`;
        await tx`INSERT INTO transiciones (trabajo_id, desde, hacia, usuario_id, usuario_nombre, motivo)
                 VALUES (${trabajoId}, ${fila.estado}, ${hacia}, ${actor.id}, ${actor.nombre}, ${motivo})`;
        await guardarEvento(tx, "trabajo.estado_cambiado", trabajoId, actor, { desde: fila.estado, hacia, motivo, ...extra }, correlacion);
    });
    return obtener(trabajoId);
}

export async function cambiarArea(trabajo: Trabajo, area: string, usuario: Usuario, correlacion?: string) {
    exigirEquipoAbierto(trabajo);
    await db.begin(async (tx) => {
        await tx`UPDATE trabajos SET area = ${area} WHERE id = ${trabajo.id}`;
        await guardarEvento(tx, "trabajo.area_asignada", trabajo.id, usuario, { anterior: trabajo.area, area }, correlacion);
    });
    return obtener(trabajo.id);
}

// Tesis activas en las que cada docente ya es revisor: sirve para repartir la carga
export async function cargasDeRevisores(): Promise<Map<number, number>> {
    const filas = await db`
        SELECT a.docente_id, count(*)::int AS carga
        FROM asignaciones a JOIN trabajos t ON t.id = a.trabajo_id
        WHERE a.rol = 'revisor' AND a.vigente = true AND t.estado NOT IN ('calificado', 'expediente_enviado', 'publicado')
        GROUP BY a.docente_id`;
    return new Map(filas.map((f: any) => [f.docente_id, f.carga]));
}

// Docentes que no pueden revisar el trabajo: sus estudiantes, su tutor y su oponente
export function excluidosDeRevision(trabajo: Trabajo) {
    return new Set([
        ...trabajo.estudiantes.map((e) => e.id),
        ...trabajo.asignaciones.filter((a) => a.rol !== "revisor").map((a) => a.docente_id),
    ]);
}

export async function asignarRevisores(trabajo: Trabajo, revisores: Persona[], segunPropuesta: boolean,
                                       motivo: string | null, usuario: Usuario, correlacion?: string) {
    if (!ESTADOS_CON_REVISORES.includes(trabajo.estado)) {
        throw new ErrorNegocio(409, "Los revisores se asignan cuando el tutor aprueba la versión final");
    }
    if (revisores.length !== REVISORES_POR_TRABAJO) {
        throw new ErrorNegocio(400, `Elija exactamente ${REVISORES_POR_TRABAJO} revisores`);
    }
    const excluidos = excluidosDeRevision(trabajo);
    if (revisores.some((r) => excluidos.has(r.id))) {
        throw new ErrorNegocio(400, "El tutor, el oponente o un estudiante del trabajo no pueden ser revisores");
    }
    await db.begin(async (tx) => {
        // Los revisores anteriores quedan en el historial como no vigentes
        await tx`UPDATE asignaciones SET vigente = false WHERE trabajo_id = ${trabajo.id} AND rol = 'revisor' AND vigente = true`;
        for (const r of revisores) {
            await tx`INSERT INTO asignaciones (trabajo_id, rol, docente_id, docente_nombre, docente_correo, asignado_por)
                     VALUES (${trabajo.id}, 'revisor', ${r.id}, ${r.nombre}, ${r.correo}, ${usuario.id})`;
        }
        await guardarEvento(tx, "trabajo.revisores_asignados", trabajo.id, usuario, {
            area: trabajo.area,
            revisores: revisores.map(({ id, nombre, correo }) => ({ id, nombre, correo })),
            segun_propuesta: segunPropuesta,
            motivo,
        }, correlacion);
    });
    return obtener(trabajo.id);
}

type Calificacion = Registro & { docente_nombre: string; puntajes: Record<string, number>; observacion: string | null; actualizado_en: string };

// El driver puede entregar el JSONB como texto; se convierte hasta tener el objeto
function comoObjeto(valor: unknown): Record<string, number> {
    let actual = valor;
    for (let i = 0; i < 2 && typeof actual === "string"; i++) actual = JSON.parse(actual);
    return actual && typeof actual === "object" ? (actual as Record<string, number>) : {};
}

async function calificacionesDe(tx: any, trabajoId: number): Promise<Calificacion[]> {
    const filas = await tx`SELECT componente, docente_id, docente_nombre, puntajes, nota, observacion, actualizado_en
                           FROM calificaciones WHERE trabajo_id = ${trabajoId} ORDER BY componente, docente_nombre`;
    return filas.map((f: any) => ({ ...f, nota: Number(f.nota), puntajes: comoObjeto(f.puntajes) }));
}

async function vigentes(tx: any, trabajoId: number): Promise<{ tutor: number | null; revisores: number[] }> {
    const filas = await tx`SELECT rol, docente_id FROM asignaciones WHERE trabajo_id = ${trabajoId} AND vigente = true AND rol IN ('tutor', 'revisor')`;
    return {
        tutor: filas.find((f: any) => f.rol === "tutor")?.docente_id ?? null,
        revisores: filas.filter((f: any) => f.rol === "revisor").map((f: any) => f.docente_id),
    };
}

async function resumenDe(tx: any, trabajoId: number) {
    const { tutor, revisores } = await vigentes(tx, trabajoId);
    return resumir(await calificacionesDe(tx, trabajoId), tutor, revisores);
}

// Lo que cada quien ve de la calificación según su rol en el trabajo
// Antes del acta: el director todo, el tutor su escrito y cada revisor solo su propia nota oral, para que califiquen sin influirse
// El estudiante ve todo cuando el trabajo queda calificado
export async function vistaCalificacion(trabajo: Trabajo, roles: string[], usuario: Usuario) {
    const cerrada = ESTADOS_CON_ACTA.includes(trabajo.estado);
    const { tutor, revisores } = await vigentes(db, trabajo.id);
    const todas = (await calificacionesDe(db, trabajo.id))
        .filter((c) => (c.componente === "escrito" ? c.docente_id === tutor : revisores.includes(c.docente_id)));
    const resumen = resumir(todas, tutor, revisores);
    const veTodo = cerrada || roles.includes("director_carrera");
    const visibles = veTodo ? todas : todas.filter((c) => c.docente_id === usuario.id);
    const puedeVer = veTodo || roles.some((r) => r === "tutor" || r === "revisor");
    const califica = (["escrito", "oral"] as Componente[]).find((c) => roles.includes(RUBRICA[c].rol)) ?? null;
    return {
        rubrica: RUBRICA,
        cerrada,
        componente_propio: califica,
        puede_calificar: califica !== null && ESTADOS_PARA_CALIFICAR[califica].includes(trabajo.estado),
        calificaciones: puedeVer ? visibles : [],
        resumen: veTodo ? resumen : { escrito: null, oral: null, revisores_calificados: resumen.revisores_calificados, completa: resumen.completa, final: null, aprobado: null },
        pendientes: {
            escrito: resumen.escrito === null,
            revisores: revisores.filter((id) => !todas.some((c) => c.componente === "oral" && c.docente_id === id)).length,
        },
    };
}

export async function registrarCalificacion(trabajo: Trabajo, componente: Componente, puntajes: Record<string, unknown>,
                                            observacion: string | null, usuario: Usuario, correlacion?: string) {
    const resultado = notaDe(componente, puntajes);
    if ("error" in resultado) throw new ErrorNegocio(400, resultado.error);
    await db.begin(async (tx) => {
        // Bloquea el trabajo para que no se cierre el acta mientras se guarda una nota
        const [fila] = await tx`SELECT estado FROM trabajos WHERE id = ${trabajo.id} FOR UPDATE`;
        if (!ESTADOS_PARA_CALIFICAR[componente].includes(fila.estado)) {
            throw new ErrorNegocio(409, componente === "escrito"
                ? "El trabajo escrito se califica desde que el tutor aprueba la versión final y hasta cerrar el acta"
                : "La exposición oral se califica con la sustentación programada");
        }
        await tx`INSERT INTO calificaciones (trabajo_id, componente, docente_id, docente_nombre, puntajes, nota, observacion)
                 VALUES (${trabajo.id}, ${componente}, ${usuario.id}, ${usuario.nombre}, ${JSON.stringify(puntajes)}::jsonb, ${resultado.nota}, ${observacion})
                 ON CONFLICT (trabajo_id, componente, docente_id) DO UPDATE
                 SET puntajes = EXCLUDED.puntajes, nota = EXCLUDED.nota, observacion = EXCLUDED.observacion, actualizado_en = now()`;
        await guardarEvento(tx, "trabajo.calificacion_registrada", trabajo.id, usuario, { componente, nota: resultado.nota }, correlacion);
    });
}
