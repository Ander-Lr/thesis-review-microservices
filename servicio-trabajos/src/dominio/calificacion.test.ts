import { describe, expect, test } from "bun:test";
import { notaDe, resumir } from "./calificacion";

const escritoPerfecto = { introduccion: 20, marco_metodologia: 20, implementacion: 20, conclusiones_referencias: 20 };

describe("rúbrica UIC", () => {
    test("el escrito promedia sus cuatro criterios de 25 %", () => {
        expect(notaDe("escrito", { introduccion: 18, marco_metodologia: 16, implementacion: 17, conclusiones_referencias: 15 })).toEqual({ nota: 16.5 });
        expect(notaDe("escrito", escritoPerfecto)).toEqual({ nota: 20 });
    });

    test("la exposición oral suma cinco aspectos sobre 4", () => {
        expect(notaDe("oral", { objetivos: 4, metodologia: 3.5, resultados: 3, conclusiones: 4, respuestas: 2.5 })).toEqual({ nota: 17 });
    });

    test("rechaza puntajes fuera de rango, incompletos o desconocidos", () => {
        expect(notaDe("oral", { objetivos: 5, metodologia: 3, resultados: 3, conclusiones: 3, respuestas: 3 })).toHaveProperty("error");
        expect(notaDe("escrito", { introduccion: 18 })).toHaveProperty("error");
        expect(notaDe("escrito", { ...escritoPerfecto, extra: 3 })).toHaveProperty("error");
        expect(notaDe("escrito", { ...escritoPerfecto, introduccion: -1 })).toHaveProperty("error");
        expect(notaDe("escrito", { ...escritoPerfecto, introduccion: 15.555 })).toHaveProperty("error");
    });

    test("la nota final pondera 60 % el escrito y 40 % el promedio oral", () => {
        const r = resumir([
            { componente: "escrito", docente_id: 1, nota: 16.5 },
            { componente: "oral", docente_id: 2, nota: 17 },
            { componente: "oral", docente_id: 3, nota: 18 },
        ], 1, [2, 3]);
        expect(r).toEqual({ escrito: 16.5, oral: 17.5, revisores_calificados: 2, completa: true, final: 16.9, aprobado: true });
    });

    test("con menos de 14 sobre 20 se reprueba", () => {
        const r = resumir([
            { componente: "escrito", docente_id: 1, nota: 13 },
            { componente: "oral", docente_id: 2, nota: 15 },
            { componente: "oral", docente_id: 3, nota: 14 },
        ], 1, [2, 3]);
        expect(r.final).toBe(13.6);
        expect(r.aprobado).toBe(false);
    });

    test("no hay nota final mientras falte alguien y no cuenta a revisores reemplazados", () => {
        const r = resumir([
            { componente: "escrito", docente_id: 1, nota: 16 },
            { componente: "oral", docente_id: 2, nota: 17 },
            { componente: "oral", docente_id: 9, nota: 10 },
        ], 1, [2, 3]);
        expect(r.completa).toBe(false);
        expect(r.final).toBeNull();
        expect(r.aprobado).toBeNull();
        expect(r.oral).toBe(17);
    });
});
