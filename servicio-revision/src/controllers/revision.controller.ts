import { ObjectId } from "mongodb";
import { ErrorNegocio } from "../config/circuito";
import { dictamenes, observaciones } from "../config/database";
import { crearEvento, guardarEvento } from "../config/eventos";
import type { Usuario } from "../config/seguridad";
import { bloqueanAprobacion, puedeVer, rolDictamen, validarCambioEstado, type Observacion } from "./reglas";
import type { Participantes } from "./trabajos.client";

const autor = (usuario: Usuario, rol: string) => ({ id: usuario.id, nombre: usuario.nombre, rol });
const actor = (usuario: Usuario) => ({ id: usuario.id, nombre: usuario.nombre });

export function aObjectId(id: string) {
    if (!ObjectId.isValid(id)) throw new ErrorNegocio(400, "Identificador inválido");
    return new ObjectId(id);
}

export async function obtenerObservacion(id: string) {
    const obs = await observaciones.findOne({ _id: aObjectId(id) });
    if (!obs) throw new ErrorNegocio(404, "Observación no encontrada");
    return obs;
}

export type NuevaObservacion = {
    trabajo_id: number;
    version_id: number;
    version_numero: number;
    ancla: { tipo: string; parrafo?: number; texto?: string; pagina?: number; linea?: number; archivo?: string };
    tipo: string;
    severidad: string;
    descripcion: string;
    visibilidad?: string;
    propuesta?: { original: string; sugerido: string };
};

export async function crear(datos: NuevaObservacion, trabajo: Participantes, usuario: Usuario, correlacion?: string) {
    const rol = trabajo.mis_roles.find((r) => r === "tutor" || r === "oponente");
    if (!rol) throw new ErrorNegocio(403, "Solo el tutor o el revisor oponente emiten observaciones");
    const ahora = new Date();
    const documento = {
        ...datos,
        visibilidad: datos.visibilidad ?? "todos",
        propuesta: datos.propuesta ? { ...datos.propuesta, estado: "pendiente" } : null,
        autor: autor(usuario, rol),
        estado: "abierta",
        version_vigente: datos.version_numero,
        ubicacion: "original",
        respuestas: [],
        historial: [{ estado: "abierta", usuario: usuario.nombre, fecha: ahora }],
        creada_en: ahora,
    };
    const { insertedId } = await observaciones.insertOne(documento);
    // Las observaciones privadas no generan aviso al estudiante
    if (documento.visibilidad === "todos") {
        await guardarEvento(crearEvento("observacion.creada", trabajo.id, actor(usuario),
            { observacion_id: insertedId.toString(), severidad: datos.severidad, version_numero: datos.version_numero }, correlacion));
    }
    return { _id: insertedId, ...documento };
}

export async function listar(trabajo: Participantes, filtros: { version_id?: string; estado?: string }) {
    const consulta: Record<string, unknown> = { trabajo_id: trabajo.id };
    if (filtros.version_id) consulta.version_id = Number(filtros.version_id);
    if (filtros.estado) consulta.estado = filtros.estado;
    const lista = await observaciones.find(consulta).sort({ creada_en: -1 }).toArray();
    return lista.filter((o) => puedeVer(o as unknown as Observacion, trabajo.mis_roles));
}

export async function responder(id: string, texto: string, trabajo: Participantes, usuario: Usuario, correlacion?: string) {
    const obs = await obtenerObservacion(id);
    if (!puedeVer(obs as unknown as Observacion, trabajo.mis_roles)) throw new ErrorNegocio(403, "No puede ver esta observación");
    const respuesta = { autor: autor(usuario, trabajo.mis_roles[0] ?? ""), texto, fecha: new Date() };
    await observaciones.updateOne({ _id: obs._id }, { $push: { respuestas: respuesta } as any });
    if (obs.visibilidad === "todos") {
        await guardarEvento(crearEvento("observacion.respondida", trabajo.id, actor(usuario), { observacion_id: id }, correlacion));
    }
    return obtenerObservacion(id);
}

export async function cambiarEstado(id: string, nuevo: string, versionNumero: number | undefined, trabajo: Participantes, usuario: Usuario, correlacion?: string) {
    const obs = await obtenerObservacion(id);
    const error = validarCambioEstado(obs as unknown as Observacion, nuevo, trabajo.mis_roles, usuario.id, versionNumero);
    if (error) throw new ErrorNegocio(409, error);
    const cambios: Record<string, unknown> = { estado: nuevo };
    if (nuevo === "atendida") cambios.atendida_en_version = versionNumero;
    // La condicion sobre el estado anterior evita que dos personas cambien la misma observacion a la vez
    const resultado = await observaciones.updateOne(
        { _id: obs._id, estado: obs.estado },
        { $set: cambios, $push: { historial: { estado: nuevo, usuario: usuario.nombre, version: versionNumero ?? null, fecha: new Date() } } as any },
    );
    if (resultado.modifiedCount === 0) throw new ErrorNegocio(409, "La observación cambió mientras la editaba");
    await guardarEvento(crearEvento("observacion.estado_cambiado", trabajo.id, actor(usuario),
        { observacion_id: id, desde: obs.estado, hacia: nuevo, version_numero: versionNumero ?? null }, correlacion));
    return obtenerObservacion(id);
}

export async function decidirPropuesta(id: string, decision: string, trabajo: Participantes, usuario: Usuario) {
    if (!trabajo.mis_roles.includes("estudiante")) throw new ErrorNegocio(403, "Solo el estudiante acepta o rechaza propuestas");
    const obs = await obtenerObservacion(id);
    if (!obs.propuesta || obs.propuesta.estado !== "pendiente") throw new ErrorNegocio(409, "No hay una propuesta pendiente");
    await observaciones.updateOne({ _id: obs._id }, { $set: { "propuesta.estado": decision } });
    return obtenerObservacion(id);
}

export type NuevoDictamen = {
    trabajo_id: number;
    version_id: number;
    version_numero: number;
    resultado: string;
    comentario: string;
    lista_verificacion?: { formato: boolean; citacion: boolean; etica: boolean };
};

export async function emitirDictamen(datos: NuevoDictamen, trabajo: Participantes, usuario: Usuario, correlacion?: string) {
    const rol = rolDictamen(trabajo.estado, trabajo.mis_roles);
    if (!rol) throw new ErrorNegocio(403, "No le corresponde emitir dictamen en el estado actual del trabajo");

    if (datos.resultado === "aprobado") {
        const pendientes = await observaciones.find({ trabajo_id: trabajo.id }).toArray();
        const graves = bloqueanAprobacion(pendientes as unknown as Observacion[]);
        if (graves > 0) throw new ErrorNegocio(409, `Hay ${graves} observaciones críticas o mayores sin verificar`);
        const lista = datos.lista_verificacion;
        // Lista de verificacion de formato citacion y etica del Anexo 17
        if (rol === "tutor" && !(lista?.formato && lista?.citacion && lista?.etica)) {
            throw new ErrorNegocio(409, "Complete la lista de verificación antes de aprobar");
        }
    }

    const dictamen = { ...datos, autor: autor(usuario, rol), estado: "vigente", fecha: new Date() };
    const { insertedId } = await dictamenes.insertOne(dictamen);
    await guardarEvento(crearEvento("dictamen.emitido", trabajo.id, actor(usuario), {
        dictamen_id: insertedId.toString(),
        version_id: datos.version_id,
        version_numero: datos.version_numero,
        resultado: datos.resultado,
        autor_rol: rol,
    }, correlacion));
    return { _id: insertedId, ...dictamen };
}

export function listarDictamenes(trabajoId: number) {
    return dictamenes.find({ trabajo_id: trabajoId }).sort({ fecha: -1 }).toArray();
}

// Bandeja del docente con observaciones atendidas que esperan su verificacion
export async function pendientesDe(usuario: Usuario) {
    const lista = await observaciones.find({ "autor.id": usuario.id, estado: "atendida" }).toArray();
    const porTrabajo = new Map<number, number>();
    for (const o of lista) porTrabajo.set(o.trabajo_id, (porTrabajo.get(o.trabajo_id) ?? 0) + 1);
    return [...porTrabajo].map(([trabajo_id, por_verificar]) => ({ trabajo_id, por_verificar }));
}
