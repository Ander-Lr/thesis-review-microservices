// Reglas del dominio de revision separadas para poder probarlas sin base de datos
export const TIPOS = ["forma", "contenido", "metodologia", "citacion", "redaccion", "etica"] as const;
export const SEVERIDADES = ["critica", "mayor", "menor", "sugerencia"] as const;
export const RESULTADOS = ["aprobado", "aprobado_con_cambios_menores", "requiere_cambios"] as const;
export const DOCENTES = ["tutor", "oponente"];

export type Observacion = {
    estado: string;
    severidad: string;
    visibilidad: string;
    autor: { id: number; rol: string };
};

// Devuelve el error o null si el cambio de estado es valido
export function validarCambioEstado(obs: Observacion, nuevo: string, roles: string[], usuarioId: number, versionNumero?: number): string | null {
    if (nuevo === "atendida") {
        if (!roles.includes("estudiante")) return "Solo el estudiante marca una observación como atendida";
        if (!["abierta", "reabierta"].includes(obs.estado)) return "La observación no está pendiente";
        if (!versionNumero) return "Indique la versión donde atendió la observación";
        return null;
    }
    if (nuevo === "verificada" || nuevo === "reabierta") {
        const esDocente = obs.autor.id === usuarioId || roles.includes("tutor");
        if (!esDocente) return "Solo el autor o el tutor verifica la observación";
        if (obs.estado !== "atendida") return "Solo se verifican observaciones atendidas";
        return null;
    }
    return "Estado no permitido";
}

// Quien puede ver una observacion
// Las de visibilidad docentes son el canal privado entre tutor y oponente
export function puedeVer(obs: Observacion, roles: string[]): boolean {
    if (obs.visibilidad === "docentes") return roles.some((r) => DOCENTES.includes(r));
    return roles.length > 0;
}

// Para aprobar no deben quedar observaciones criticas o mayores sin verificar
export function bloqueanAprobacion(lista: Observacion[]): number {
    return lista.filter((o) => ["critica", "mayor"].includes(o.severidad) && o.estado !== "verificada").length;
}

export function rolDictamen(estadoTrabajo: string, roles: string[]): string | null {
    if (estadoTrabajo === "en_revision_tutor" && roles.includes("tutor")) return "tutor";
    if (estadoTrabajo === "revision_oponente" && roles.includes("oponente")) return "oponente";
    return null;
}
