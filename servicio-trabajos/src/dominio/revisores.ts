// Propuesta de revisores por área de conocimiento
// Es una función pura: recibe los datos ya consultados y devuelve el orden, así se prueba sin base de datos

export const REVISORES_POR_TRABAJO = 2;

// Estados en los que el director puede asignar revisores: desde que el tutor aprueba la versión final
export const ESTADOS_CON_REVISORES = ["version_final", "revision_oponente", "sustentacion_programada"];

// Lo que el docente dicta en el periodo pesa más que sus títulos; los títulos son el respaldo
export const SIN_AFINIDAD = 4;
export const AFINIDAD: Record<number, string> = {
    1: "Dicta materias del área",
    2: "Título en el área (principal)",
    3: "Título en el área (secundaria)",
    [SIN_AFINIDAD]: "Sin afinidad con el área",
};

type AreaPerfil = { area: string; nombre: string; prioridad: number };
type Materia = { nrc: string; nombre: string; pao: number; area: string | null };

export type PerfilArea = {
    correo: string;
    titulos: { titulo: string; nivel: string }[];
    areas: AreaPerfil[];
    materias?: Materia[];
    estudiantes_uic?: number;
};
export type DocenteCarrera = { id: number; nombre: string; correo: string };

export type Candidato = {
    docente_id: number;
    nombre: string;
    correo: string;
    prioridad: number;
    afinidad: string;
    areas: AreaPerfil[];
    titulos: { titulo: string; nivel: string }[];
    // Materias del área de la tesis que dicta en el periodo
    materias: { nrc: string; nombre: string; pao: number }[];
    carga: number;
    estudiantes_uic: number;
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

function prioridadDe(perfil: PerfilArea | undefined, area: string) {
    if (perfil?.materias?.some((m) => m.area === area)) return 1;
    const titulo = perfil?.areas.find((a) => a.area === area)?.prioridad;
    return titulo === 1 ? 2 : titulo === 2 ? 3 : SIN_AFINIDAD;
}

export function proponerRevisores({ area, docentes, perfiles, cargas, excluidos }: Entrada): Candidato[] {
    const perfilDe = new Map(perfiles.map((p) => [p.correo.toLowerCase(), p]));
    const candidatos = docentes
        .filter((d) => !excluidos.has(d.id))
        .map((d) => {
            const perfil = perfilDe.get(d.correo.toLowerCase());
            const prioridad = prioridadDe(perfil, area);
            return {
                docente_id: d.id,
                nombre: d.nombre,
                correo: d.correo,
                prioridad,
                afinidad: AFINIDAD[prioridad]!,
                areas: perfil?.areas ?? [],
                titulos: perfil?.titulos ?? [],
                materias: (perfil?.materias ?? []).filter((m) => m.area === area).map(({ nrc, nombre, pao }) => ({ nrc, nombre, pao })),
                carga: cargas.get(d.id) ?? 0,
                estudiantes_uic: perfil?.estudiantes_uic ?? 0,
                propuesto: false,
            };
        })
        // Afinidad primero, luego menos trabajo (tesis que revisa y estudiantes que tutoriza); el nombre desempata
        .sort((a, b) => a.prioridad - b.prioridad
            || (a.carga + a.estudiantes_uic) - (b.carga + b.estudiantes_uic)
            || a.nombre.localeCompare(b.nombre, "es"));
    // Solo se propone automáticamente a quien tiene alguna afinidad con el área
    candidatos.filter((c) => c.prioridad < SIN_AFINIDAD).slice(0, REVISORES_POR_TRABAJO).forEach((c) => { c.propuesto = true; });
    return candidatos;
}

export const mismaSeleccion = (a: number[], b: number[]) => a.length === b.length && a.every((id) => b.includes(id));
