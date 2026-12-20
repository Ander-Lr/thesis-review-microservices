import { REVISORES_POR_TRABAJO } from "./revisores";

// Rúbrica UIC del trabajo de titulación
// El tutor califica el trabajo escrito (60 %) y cada revisor la exposición oral (40 %); la nota final es sobre 20

export type Componente = "escrito" | "oral";
type Criterio = { clave: string; nombre: string; maximo: number; peso?: number };

export const RUBRICA: Record<Componente, { nombre: string; rol: string; ponderacion: number; criterios: Criterio[] }> = {
    escrito: {
        nombre: "Trabajo escrito",
        rol: "tutor",
        ponderacion: 0.6,
        // Cada criterio se califica sobre 20 y pesa 25 %
        criterios: [
            { clave: "introduccion", nombre: "Introducción y estado del arte", maximo: 20, peso: 0.25 },
            { clave: "marco_metodologia", nombre: "Marco teórico / conceptual y metodología / técnicas / diseño", maximo: 20, peso: 0.25 },
            { clave: "implementacion", nombre: "Implementación / pruebas y/o resultados", maximo: 20, peso: 0.25 },
            { clave: "conclusiones_referencias", nombre: "Conclusiones y recomendaciones y referencias bibliográficas", maximo: 20, peso: 0.25 },
        ],
    },
    oral: {
        nombre: "Exposición oral",
        rol: "revisor",
        ponderacion: 0.4,
        // Cinco aspectos sobre 4 cada uno: su suma es la calificación total sobre 20
        criterios: [
            { clave: "objetivos", nombre: "Exposición de objetivos", maximo: 4 },
            { clave: "metodologia", nombre: "Descripción de la metodología aplicada", maximo: 4 },
            { clave: "resultados", nombre: "Presentación de los resultados alcanzados / observados", maximo: 4 },
            { clave: "conclusiones", nombre: "Conclusiones y recomendaciones", maximo: 4 },
            { clave: "respuestas", nombre: "Respuestas a las interrogantes del tribunal", maximo: 4 },
        ],
    },
};

// Estados en que cada componente se puede registrar o corregir; al quedar calificado ya no cambia
export const ESTADOS_PARA_CALIFICAR: Record<Componente, string[]> = {
    escrito: ["version_final", "revision_oponente", "sustentacion_programada"],
    oral: ["sustentacion_programada"],
};

export const esComponente = (valor: string): valor is Componente => valor === "escrito" || valor === "oral";

const redondear = (n: number) => Math.round(n * 100) / 100;

// Lineamientos UIC v9 (2026): se aprueba con la suma ponderada igual o superior a 14 sobre 20
export const NOTA_MINIMA = 14;

// Devuelve la nota del componente sobre 20, o el motivo del rechazo
export function notaDe(componente: Componente, puntajes: Record<string, unknown>): { nota: number } | { error: string } {
    const { criterios } = RUBRICA[componente];
    const sobrantes = Object.keys(puntajes).filter((k) => !criterios.some((c) => c.clave === k));
    if (sobrantes.length) return { error: `Criterio desconocido: ${sobrantes.join(", ")}` };
    for (const c of criterios) {
        const valor = puntajes[c.clave];
        if (typeof valor !== "number" || !Number.isFinite(valor)) return { error: `Falta la calificación de "${c.nombre}"` };
        if (valor < 0 || valor > c.maximo) return { error: `"${c.nombre}" va de 0 a ${c.maximo}` };
        if (redondear(valor) !== valor) return { error: `"${c.nombre}" admite como máximo dos decimales` };
    }
    const nota = componente === "escrito"
        ? criterios.reduce((s, c) => s + (puntajes[c.clave] as number) * c.peso!, 0)
        : criterios.reduce((s, c) => s + (puntajes[c.clave] as number), 0);
    return { nota: redondear(nota) };
}

export type Registro = { componente: Componente; docente_id: number; nota: number };

export type Resumen = {
    escrito: number | null;
    // Promedio de los revisores vigentes que ya calificaron
    oral: number | null;
    revisores_calificados: number;
    completa: boolean;
    final: number | null;
    aprobado: boolean | null;
};

// Junta las notas del tutor y de los revisores vigentes; ignora las de docentes que ya no tienen ese rol
export function resumir(registros: Registro[], tutorId: number | null, revisoresIds: number[]): Resumen {
    const escrito = registros.find((r) => r.componente === "escrito" && r.docente_id === tutorId)?.nota ?? null;
    const orales = registros.filter((r) => r.componente === "oral" && revisoresIds.includes(r.docente_id)).map((r) => r.nota);
    const oral = orales.length ? redondear(orales.reduce((s, n) => s + n, 0) / orales.length) : null;
    const completa = escrito !== null && orales.length === REVISORES_POR_TRABAJO;
    const final = completa
        ? redondear(escrito! * RUBRICA.escrito.ponderacion + oral! * RUBRICA.oral.ponderacion)
        : null;
    return { escrito, oral, revisores_calificados: orales.length, completa, final, aprobado: final === null ? null : final >= NOTA_MINIMA };
}
