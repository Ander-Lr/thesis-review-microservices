import nodemailer from "nodemailer";
import { db } from "../config/database";
import type { Evento } from "../config/eventos";
import { mensajeDe, rolesDestino } from "../mensajes";

// Adaptador del correo institucional por SMTP
const transporte = nodemailer.createTransport({
    host: process.env.SMTP_HOST ?? "localhost",
    port: Number(process.env.SMTP_PORT ?? 1025),
    secure: false,
});
const REMITENTE = process.env.CORREO_REMITENTE ?? "tesis@espe.edu.ec";

// Copia local de participantes que se mantiene con eventos
// Asi este servicio no consulta la base de trabajos y funciona aunque ese servicio este caido
async function actualizarParticipantes(evento: Evento) {
    const d = evento.datos as Record<string, any>;
    if (evento.tipo === "trabajo.creado") {
        await db`INSERT INTO trabajos (trabajo_id, titulo) VALUES (${evento.trabajo_id}, ${d.titulo}) ON CONFLICT (trabajo_id) DO UPDATE SET titulo = ${d.titulo}`;
        for (const e of d.estudiantes ?? []) {
            await db`INSERT INTO participantes (trabajo_id, usuario_id, rol, nombre, correo)
                     VALUES (${evento.trabajo_id}, ${e.id}, 'estudiante', ${e.nombre}, ${e.correo}) ON CONFLICT DO NOTHING`;
        }
    }
    if (evento.tipo === "trabajo.asignacion_registrada") {
        await db`DELETE FROM participantes WHERE trabajo_id = ${evento.trabajo_id} AND rol = ${d.rol}`;
        await db`INSERT INTO participantes (trabajo_id, usuario_id, rol, nombre, correo)
                 VALUES (${evento.trabajo_id}, ${d.docente.id}, ${d.rol}, ${d.docente.nombre}, ${d.docente.correo}) ON CONFLICT DO NOTHING`;
    }
    // Los dos revisores llegan juntos y reemplazan a los anteriores
    if (evento.tipo === "trabajo.revisores_asignados") {
        await db`DELETE FROM participantes WHERE trabajo_id = ${evento.trabajo_id} AND rol = 'revisor'`;
        for (const r of d.revisores ?? []) {
            await db`INSERT INTO participantes (trabajo_id, usuario_id, rol, nombre, correo)
                     VALUES (${evento.trabajo_id}, ${r.id}, 'revisor', ${r.nombre}, ${r.correo}) ON CONFLICT DO NOTHING`;
        }
    }
}

export async function procesarEvento(evento: Evento) {
    await actualizarParticipantes(evento);
    const mensaje = mensajeDe(evento);
    if (!mensaje) return;

    const roles = rolesDestino(evento);
    const destinatarios = await db`SELECT DISTINCT usuario_id, correo, rol FROM participantes WHERE trabajo_id = ${evento.trabajo_id}`;
    const [trabajo] = await db`SELECT titulo FROM trabajos WHERE trabajo_id = ${evento.trabajo_id}`;
    const texto = trabajo ? `${mensaje} en ${trabajo.titulo}` : mensaje;

    const vistos = new Set<number>();
    for (const persona of destinatarios) {
        // No se avisa a quien hizo la accion
        if (persona.usuario_id === evento.actor.id || vistos.has(persona.usuario_id)) continue;
        if (roles && !roles.includes(persona.rol)) continue;
        vistos.add(persona.usuario_id);
        await db`INSERT INTO notificaciones (evento_id, usuario_id, correo, trabajo_id, tipo, mensaje)
                 VALUES (${evento.id}, ${persona.usuario_id}, ${persona.correo}, ${evento.trabajo_id}, ${evento.tipo}, ${texto})
                 ON CONFLICT (evento_id, usuario_id) DO NOTHING`;
    }
}

async function enviarCorreo(para: string, asunto: string, cuerpo: string) {
    await transporte.sendMail({ from: REMITENTE, to: para, subject: asunto, text: cuerpo });
}

// Envia los correos inmediatos pendientes
// Si el servidor de correo falla quedan pendientes y se reintentan en la siguiente vuelta
export async function enviarInmediatos() {
    const pendientes = await db`
        SELECT n.id, n.correo, n.mensaje FROM notificaciones n
        LEFT JOIN preferencias p ON p.usuario_id = n.usuario_id
        WHERE n.correo_enviado = false AND COALESCE(p.modo, 'inmediato') = 'inmediato'
        ORDER BY n.id LIMIT 50`;
    for (const n of pendientes) {
        try {
            await enviarCorreo(n.correo, "Sistema de revisión de tesis", n.mensaje);
            await db`UPDATE notificaciones SET correo_enviado = true WHERE id = ${n.id}`;
        } catch {
            console.log("Correo institucional no disponible, se reintentará");
            return;
        }
    }
}

// Agrupa en un solo correo los avisos de quienes eligieron resumen diario
export async function enviarResumenes() {
    const pendientes = await db`
        SELECT n.id, n.usuario_id, n.correo, n.mensaje FROM notificaciones n
        JOIN preferencias p ON p.usuario_id = n.usuario_id
        WHERE n.correo_enviado = false AND p.modo = 'resumen_diario' ORDER BY n.id`;
    const porUsuario = new Map<number, { correo: string; ids: number[]; lineas: string[] }>();
    for (const n of pendientes) {
        const grupo = porUsuario.get(n.usuario_id) ?? { correo: n.correo, ids: [] as number[], lineas: [] as string[] };
        grupo.ids.push(n.id);
        grupo.lineas.push(`• ${n.mensaje}`);
        porUsuario.set(n.usuario_id, grupo);
    }
    for (const grupo of porUsuario.values()) {
        try {
            await enviarCorreo(grupo.correo, "Resumen diario del sistema de revisión de tesis", grupo.lineas.join("\n"));
            await db`UPDATE notificaciones SET correo_enviado = true WHERE id IN ${db(grupo.ids)}`;
        } catch {
            console.log("Correo institucional no disponible, el resumen se reintentará");
            return;
        }
    }
}

export function listar(usuarioId: number) {
    return db`SELECT id, trabajo_id, tipo, mensaje, leida, fecha FROM notificaciones WHERE usuario_id = ${usuarioId} ORDER BY id DESC LIMIT 50`;
}

export async function marcarLeida(id: number, usuarioId: number) {
    const filas = await db`UPDATE notificaciones SET leida = true WHERE id = ${id} AND usuario_id = ${usuarioId} RETURNING id`;
    return filas.length > 0;
}

export async function obtenerPreferencia(usuarioId: number) {
    const [fila] = await db`SELECT modo FROM preferencias WHERE usuario_id = ${usuarioId}`;
    return { modo: fila?.modo ?? "inmediato" };
}

export async function guardarPreferencia(usuarioId: number, modo: string) {
    await db`INSERT INTO preferencias (usuario_id, modo) VALUES (${usuarioId}, ${modo}) ON CONFLICT (usuario_id) DO UPDATE SET modo = ${modo}`;
    return { modo };
}
