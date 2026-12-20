import { REVISORES_POR_TRABAJO } from "./revisores";

// Ciclo de vida del trabajo segun la Figura 1 de los requerimientos
export const ESTADOS = [
    "perfil_aprobado",
    "en_desarrollo",
    "en_revision_tutor",
    "version_final",
    "revision_oponente",
    "sustentacion_programada",
    "calificado",
    "expediente_enviado",
    "publicado",
] as const;

export type Estado = (typeof ESTADOS)[number];

// Cada transicion indica que rol puede ejecutarla
// sistema significa que la ejecuta un evento de otro microservicio
const TRANSICIONES: Record<string, string[]> = {
    "perfil_aprobado>en_desarrollo": ["tutor", "director_carrera"],
    "en_desarrollo>en_revision_tutor": ["sistema"],
    "en_revision_tutor>en_desarrollo": ["sistema"],
    "en_revision_tutor>version_final": ["sistema"],
    "version_final>en_desarrollo": ["sistema"],
    "version_final>revision_oponente": ["director_carrera"],
    "version_final>sustentacion_programada": ["director_carrera"],
    "revision_oponente>en_desarrollo": ["sistema"],
    "revision_oponente>sustentacion_programada": ["director_carrera"],
    "sustentacion_programada>calificado": ["director_carrera"],
    "calificado>expediente_enviado": ["director_carrera"],
    "expediente_enviado>calificado": ["biblioteca"],
    "expediente_enviado>publicado": ["biblioteca"],
};

export function esEstado(valor: string): valor is Estado {
    return (ESTADOS as readonly string[]).includes(valor);
}

export function rolesPermitidos(desde: string, hacia: string): string[] {
    return TRANSICIONES[`${desde}>${hacia}`] ?? [];
}

// Devuelve el motivo del rechazo o null si la transicion es valida
export function validarTransicion(desde: string, hacia: string, roles: string[]): string | null {
    if (!esEstado(hacia)) return "El estado destino no existe";
    const permitidos = rolesPermitidos(desde, hacia);
    if (permitidos.length === 0) return `No se puede pasar de ${desde} a ${hacia}`;
    if (!roles.some((rol) => permitidos.includes(rol))) {
        return permitidos.includes("sistema")
            ? "Este cambio ocurre solo por el flujo de revisión"
            : `Solo ${permitidos.join(" o ")} puede hacer este cambio`;
    }
    return null;
}

// Requisitos de datos ademas del rol: la sustentacion necesita a sus revisores y el acta, todas las notas
export function requisitoPendiente(hacia: string, contexto: { revisores: number; calificacionCompleta?: boolean }): string | null {
    if (hacia === "sustentacion_programada" && contexto.revisores < REVISORES_POR_TRABAJO) {
        return `Asigne los ${REVISORES_POR_TRABAJO} revisores antes de programar la sustentación`;
    }
    if (hacia === "calificado" && !contexto.calificacionCompleta) {
        return "Faltan calificaciones: el tutor califica el trabajo escrito y cada revisor la exposición oral";
    }
    return null;
}

// Con el acta cerrada ya hay una nota: tutor, oponente, revisores y área quedan fijos
export const ESTADOS_CON_ACTA = ["calificado", "expediente_enviado", "publicado"];

export function motivoEquipoFijo(estado: string): string | null {
    return ESTADOS_CON_ACTA.includes(estado)
        ? "El trabajo ya fue calificado: no se pueden cambiar el tutor, el oponente, los revisores ni el área"
        : null;
}

export function siguientesEstados(desde: string, roles: string[]): string[] {
    return Object.entries(TRANSICIONES)
        .filter(([clave, permitidos]) => clave.startsWith(`${desde}>`) && roles.some((r) => permitidos.includes(r)))
        .map(([clave]) => clave.split(">")[1]!);
}
