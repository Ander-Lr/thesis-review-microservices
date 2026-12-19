import { describe, expect, test } from "bun:test";
import { mismaSeleccion, proponerRevisores, type PerfilArea } from "./revisores";

const docente = (id: number, nombre: string) => ({ id, nombre, correo: `${nombre.toLowerCase()}@espe.edu.ec` });
const perfil = (nombre: string, areas: [string, number][]): PerfilArea => ({
    correo: `${nombre.toLowerCase()}@espe.edu.ec`,
    titulos: [{ titulo: "Magíster", nivel: "maestria" }],
    areas: areas.map(([area, prioridad]) => ({ area, nombre: area, prioridad })),
});

const docentes = [docente(1, "Ana"), docente(2, "Bruno"), docente(3, "Carla"), docente(4, "Diego"), docente(5, "Elena")];
const perfiles = [
    perfil("Ana", [["SEG", 1]]),
    perfil("Bruno", [["RED", 1], ["SEG", 2]]),
    perfil("Carla", [["SEG", 1]]),
    perfil("Diego", [["SOF", 1]]),
];

const propuestos = (candidatos: ReturnType<typeof proponerRevisores>) => candidatos.filter((c) => c.propuesto).map((c) => c.nombre);

describe("propuesta de revisores por área", () => {
    test("prefiere el área principal y desempata por menor carga", () => {
        const candidatos = proponerRevisores({ area: "SEG", docentes, perfiles, cargas: new Map([[1, 3], [3, 1]]), excluidos: new Set() });
        expect(propuestos(candidatos)).toEqual(["Carla", "Ana"]);
        expect(candidatos.map((c) => c.nombre)).toEqual(["Carla", "Ana", "Bruno", "Diego", "Elena"]);
        expect(candidatos[2]!.afinidad).toBe("Área secundaria");
    });

    test("excluye al tutor y a los estudiantes del trabajo", () => {
        const candidatos = proponerRevisores({ area: "SEG", docentes, perfiles, cargas: new Map(), excluidos: new Set([1]) });
        expect(candidatos.some((c) => c.docente_id === 1)).toBe(false);
        expect(propuestos(candidatos)).toEqual(["Carla", "Bruno"]);
    });

    test("sin suficientes docentes del área no propone a quien no tiene afinidad", () => {
        const candidatos = proponerRevisores({ area: "SOF", docentes, perfiles, cargas: new Map(), excluidos: new Set() });
        expect(propuestos(candidatos)).toEqual(["Diego"]);
        expect(candidatos.find((c) => c.nombre === "Elena")!.prioridad).toBe(3);
    });

    test("el mismo empate da siempre el mismo resultado", () => {
        const a = proponerRevisores({ area: "SEG", docentes, perfiles, cargas: new Map(), excluidos: new Set() });
        const b = proponerRevisores({ area: "SEG", docentes: [...docentes].reverse(), perfiles, cargas: new Map(), excluidos: new Set() });
        expect(propuestos(a)).toEqual(propuestos(b));
    });

    test("compara selecciones sin importar el orden", () => {
        expect(mismaSeleccion([3, 1], [1, 3])).toBe(true);
        expect(mismaSeleccion([3, 2], [1, 3])).toBe(false);
    });
});
