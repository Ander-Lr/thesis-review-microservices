import { db } from "../config/database";
import { ErrorNegocio } from "../config/circuito";
import { crearEvento, type Actor } from "../config/eventos";
import type { Usuario } from "../config/seguridad";
import { validarTransicion } from "../dominio/ciclo_vida";
import type { Persona } from "./identidad.client";

export type Trabajo = {
    id: number;
    titulo: string;
    carrera_id: number;
    periodo: string;
    nrc: string | null;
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

export type Filtros = { estado?: string; titulo?: string; periodo?: string; estudiante?: string; tutor?: string };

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
        .filter((t) => contiene(t.titulo, filtros.titulo))
        .filter((t) => !filtros.estudiante || t.estudiantes.some((e) => contiene(e.nombre, filtros.estudiante)))
        .filter((t) => !filtros.tutor || t.asignaciones.some((a) => a.rol === "tutor" && contiene(a.docente_nombre, filtros.tutor)));
}

function guardarEvento(tx: any, tipo: string, trabajoId: number, actor: Actor, datos: Record<string, unknown>, correlacion?: string) {
    const evento = crearEvento(tipo, trabajoId, actor, datos, correlacion);
    return tx`INSERT INTO outbox (id, tipo, contenido) VALUES (${evento.id}, ${tipo}, ${JSON.stringify(evento)}::jsonb)`;
}

export type NuevoTrabajo = { titulo: string; periodo: string; nrc?: string };

export async function crear(usuario: Usuario, datos: NuevoTrabajo, estudiantes: Persona[], correlacion?: string) {
    const id = await db.begin(async (tx) => {
        const [fila] = await tx`
            INSERT INTO trabajos (titulo, carrera_id, periodo, nrc)
            VALUES (${datos.titulo}, ${usuario.carrera_id}, ${datos.periodo}, ${datos.nrc ?? null})
            RETURNING id`;
        for (const e of estudiantes) {
            await tx`INSERT INTO estudiantes_trabajo (trabajo_id, usuario_id, nombre, correo) VALUES (${fila.id}, ${e.id}, ${e.nombre}, ${e.correo})`;
        }
        await tx`INSERT INTO transiciones (trabajo_id, desde, hacia, usuario_id, usuario_nombre, motivo)
                 VALUES (${fila.id}, 'perfil_aprobado', 'perfil_aprobado', ${usuario.id}, ${usuario.nombre}, 'Trabajo creado al aprobarse el perfil')`;
        await guardarEvento(tx, "trabajo.creado", fila.id, usuario, {
            titulo: datos.titulo,
            carrera_id: usuario.carrera_id,
            estudiantes: estudiantes.map(({ id, nombre, correo }) => ({ id, nombre, correo })),
        }, correlacion);
        return fila.id as number;
    });
    return obtener(id);
}

export async function asignar(trabajo: Trabajo, rol: string, docente: Persona, usuario: Usuario, correlacion?: string) {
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
        await tx`UPDATE trabajos SET estado = ${hacia} WHERE id = ${trabajoId}`;
        await tx`INSERT INTO transiciones (trabajo_id, desde, hacia, usuario_id, usuario_nombre, motivo)
                 VALUES (${trabajoId}, ${fila.estado}, ${hacia}, ${actor.id}, ${actor.nombre}, ${motivo})`;
        await guardarEvento(tx, "trabajo.estado_cambiado", trabajoId, actor, { desde: fila.estado, hacia, motivo, ...extra }, correlacion);
    });
    return obtener(trabajoId);
}
