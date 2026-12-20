import { describe, expect, test } from "bun:test";
import { mismaSeleccion, proponerRevisores, SIN_AFINIDAD, type PerfilArea } from "./revisores";

const docente = (id: number, nombre: string) => ({ id, nombre, correo: `${nombre.toLowerCase()}@espe.edu.ec` });
const perfil = (nombre: string, areas: [string, number][], materias: string[] = [], uic = 0): PerfilArea => ({
    correo: `${nombre.toLowerCase()}@espe.edu.ec`,
    titulos: [{ titulo: "Magíster", nivel: "maestria" }],
    areas: areas.map(([area, prioridad]) => ({ area, nombre: area, prioridad })),
    materias: materias.map((area, i) => ({ nrc: String(i), nombre: `Materia de ${area}`, pao: 5, area })),
    estudiantes_uic: uic,
});

const docentes = [docente(1, "Ana"), docente(2, "Bruno"), docente(3, "Carla"), docente(4, "Diego"), docente(5, "Elena")];
const perfiles = [
    perfil("Ana", [["SEG", 1]]),
    perfil("Bruno", [["RED", 1], ["SEG", 2]]),
    perfil("Carla", [["SEG", 1]]),
    perfil("Diego", [["SOF", 1]], ["SEG"]),
];

const propuestos = (candidatos: ReturnType<typeof proponerRevisores>) => candidatos.filter((c) => c.propuesto).map((c) => c.nombre);
const proponer = (area: string, cambios: Partial<Parameters<typeof proponerRevisores>[0]> = {}) =>
    proponerRevisores({ area, docentes, perfiles, cargas: new Map(), excluidos: new Set(), ...cambios });

describe("propuesta de revisores por área", () => {
    test("quien dicta una materia del área va antes que quien solo tiene el título", () => {
        const candidatos = proponer("SEG");
        expect(candidatos[0]!.nombre).toBe("Diego");
        expect(candidatos[0]!.afinidad).toBe("Dicta materias del área");
        expect(candidatos[0]!.materias.map((m) => m.nombre)).toEqual(["Materia de SEG"]);
        expect(propuestos(candidatos)).toEqual(["Diego", "Ana"]);
    });

    test("entre títulos prefiere el área principal y desempata por menor carga", () => {
        const candidatos = proponer("SEG", { excluidos: new Set([4]), cargas: new Map([[1, 3], [3, 1]]) });
        expect(propuestos(candidatos)).toEqual(["Carla", "Ana"]);
        expect(candidatos.map((c) => c.nombre)).toEqual(["Carla", "Ana", "Bruno", "Elena"]);
        expect(candidatos[2]!.afinidad).toBe("Título en el área (secundaria)");
    });

    test("los estudiantes de titulación que tutoriza cuentan como carga", () => {
        const conTutorias = [perfil("Ana", [["SEG", 1]], [], 3), perfil("Carla", [["SEG", 1]], [], 0)];
        expect(propuestos(proponer("SEG", { perfiles: conTutorias }))).toEqual(["Carla", "Ana"]);
    });

    test("excluye al tutor y a los estudiantes del trabajo", () => {
        const candidatos = proponer("SEG", { excluidos: new Set([4, 1]) });
        expect(candidatos.some((c) => c.docente_id === 1 || c.docente_id === 4)).toBe(false);
        expect(propuestos(candidatos)).toEqual(["Carla", "Bruno"]);
    });

    test("sin suficientes docentes del área no propone a quien no tiene afinidad", () => {
        const candidatos = proponer("SOF");
        expect(propuestos(candidatos)).toEqual(["Diego"]);
        expect(candidatos.find((c) => c.nombre === "Elena")!.prioridad).toBe(SIN_AFINIDAD);
    });

    test("el mismo empate da siempre el mismo resultado", () => {
        expect(propuestos(proponer("SEG"))).toEqual(propuestos(proponer("SEG", { docentes: [...docentes].reverse() })));
    });

    test("compara selecciones sin importar el orden", () => {
        expect(mismaSeleccion([3, 1], [1, 3])).toBe(true);
        expect(mismaSeleccion([3, 2], [1, 3])).toBe(false);
    });
});
