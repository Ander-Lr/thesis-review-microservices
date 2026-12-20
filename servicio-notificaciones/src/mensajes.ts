import type { Evento } from "./config/eventos";

const NOMBRES_ESTADO: Record<string, string> = {
    perfil_aprobado: "perfil aprobado",
    en_desarrollo: "en desarrollo",
    en_revision_tutor: "en revisión del tutor",
    version_final: "versión final aprobada",
    revision_oponente: "revisión del oponente",
    sustentacion_programada: "sustentación programada",
    calificado: "calificado",
    expediente_enviado: "expediente enviado",
    publicado: "publicado",
};

const RESULTADOS: Record<string, string> = {
    aprobado: "aprobado",
    aprobado_con_cambios_menores: "aprobado con cambios menores",
    requiere_cambios: "requiere cambios",
};

// Texto que recibe cada persona segun el tipo de evento
export function mensajeDe(evento: Evento): string | null {
    const d = evento.datos as Record<string, any>;
    switch (evento.tipo) {
        case "trabajo.creado": return "Se registró tu trabajo de integración curricular";
        case "trabajo.asignacion_registrada": return `${d.docente?.nombre} fue asignado como ${d.rol}`;
        case "trabajo.revisores_asignados":
            return `Se asignaron como revisores a ${(d.revisores ?? []).map((r: { nombre: string }) => r.nombre).join(" y ")}`;
        case "trabajo.estado_cambiado":
            if (d.hacia === "calificado" && typeof d.nota_final === "number") {
                return `El trabajo fue calificado con ${d.nota_final.toFixed(2).replace(".", ",")} sobre 20`;
            }
            return `El trabajo pasó a ${NOMBRES_ESTADO[d.hacia] ?? d.hacia}`;
        case "version.cargada": return `Nueva versión ${d.numero} cargada por ${evento.actor.nombre}`;
        case "version.pdf_listo": return `El PDF de la versión ${d.numero} está listo para revisión`;
        case "version.pdf_error": return `La versión ${d.numero} tiene errores, revise el detalle en el sistema`;
        case "observacion.creada": return `Nueva observación ${d.severidad} en la versión ${d.version_numero}`;
        case "observacion.respondida": return `${evento.actor.nombre} respondió una observación`;
        case "observacion.estado_cambiado": return `Una observación pasó a ${d.hacia}`;
        case "dictamen.emitido": return `Dictamen ${RESULTADOS[d.resultado] ?? d.resultado} para la versión ${d.version_numero}`;
        case "similitud.registrada":
            return d.excede
                ? `Alerta, la similitud de ${d.porcentaje}% supera el umbral de ${d.umbral}%`
                : `Similitud registrada de ${d.porcentaje}%`;
        case "version.final_marcada": return `La versión ${d.numero} quedó como versión final`;
        case "version.final_rechazada": return `La versión final fue rechazada porque ${String(d.motivo).toLowerCase()}`;
        case "version.reapertura": return "Se habilitaron nuevas cargas de versiones";
        default: return null;
    }
}

// Algunos avisos solo interesan a ciertos roles
export function rolesDestino(evento: Evento): string[] | null {
    if (evento.tipo === "version.pdf_error") return ["estudiante"];
    if (evento.tipo === "version.pdf_listo") return ["tutor", "oponente"];
    return null;
}
