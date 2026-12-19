// Propuesta de revisores por área de conocimiento
// Es una función pura: recibe los datos ya consultados y devuelve el orden, así se prueba sin base de datos

export const REVISORES_POR_TRABAJO = 2;

// Estados en los que el director puede asignar revisores: desde que el tutor aprueba la versión final
export const ESTADOS_CON_REVISORES = ["version_final", "revision_oponente", "sustentacion_programada"];

// 1 = el área de la tesis es su área principal, 2 = secundaria, 3 = sin esa área en su perfil
export const AFINIDAD: Record<number, string> = { 1: "Área principal", 2: "Área secundaria", 3: "Sin afinidad con el área" };

export type PerfilArea = {
    correo: string;
    titulos: { titulo: string; nivel: string }[];
    areas: { area: string; nombre: string; prioridad: number }[];
};
export type DocenteCarrera = { id: number; nombre: string; correo: string };

export type Candidato = {
    docente_id: number;
    nombre: string;
    correo: string;
    prioridad: number;
    afinidad: string;
    areas: { area: string; nombre: string; prioridad: number }[];
    titulos: { titulo: string; nivel: string }[];
    carga: number;
    propuesto: boolean;
};

type Entrada = {
    area: string;
    docentes: DocenteCarrera[];
    perfiles: PerfilArea[];
    // Tesis activas en las que cada docente ya es revisor
    cargas: Map<number, number>;
    // Tutor, oponente y estudiantes del trabajo: no pueden revisarlo
    excluidos: Set<number>;
};

export function proponerRevisores({ area, docentes, perfiles, cargas, excluidos }: Entrada): Candidato[] {
    const perfilDe = new Map(perfiles.map((p) => [p.correo.toLowerCase(), p]));
    const candidatos = docentes
        .filter((d) => !excluidos.has(d.id))
        .map((d) => {
            const perfil = perfilDe.get(d.correo.toLowerCase());
            const prioridad = perfil?.areas.find((a) => a.area === area)?.prioridad ?? 3;
            return {
                docente_id: d.id,
                nombre: d.nombre,
                correo: d.correo,
                prioridad,
                afinidad: AFINIDAD[prioridad] ?? AFINIDAD[3]!,
                areas: perfil?.areas ?? [],
                titulos: perfil?.titulos ?? [],
                carga: cargas.get(d.id) ?? 0,
                propuesto: false,
            };
        })
        // Afinidad primero, luego menos carga; el nombre desempata para que el resultado sea reproducible
        .sort((a, b) => a.prioridad - b.prioridad || a.carga - b.carga || a.nombre.localeCompare(b.nombre, "es"));
    // Solo se propone automáticamente a quien tiene el área en su perfil
    candidatos.filter((c) => c.prioridad < 3).slice(0, REVISORES_POR_TRABAJO).forEach((c) => { c.propuesto = true; });
    return candidatos;
}

export const mismaSeleccion = (a: number[], b: number[]) => a.length === b.length && a.every((id) => b.includes(id));
