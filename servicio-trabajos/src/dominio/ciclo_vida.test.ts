import { describe, expect, test } from "bun:test";
import { siguientesEstados, validarTransicion } from "./ciclo_vida";

describe("ciclo de vida del trabajo", () => {
    test("el director inicia el desarrollo", () => {
        expect(validarTransicion("perfil_aprobado", "en_desarrollo", ["director_carrera"])).toBeNull();
    });

    test("el estudiante no puede aprobar su propio trabajo", () => {
        expect(validarTransicion("en_revision_tutor", "version_final", ["estudiante"])).not.toBeNull();
    });

    test("no se puede saltar estados", () => {
        expect(validarTransicion("en_desarrollo", "publicado", ["director_carrera"])).not.toBeNull();
    });

    test("solo biblioteca publica", () => {
        expect(validarTransicion("expediente_enviado", "publicado", ["director_carrera"])).not.toBeNull();
        expect(validarTransicion("expediente_enviado", "publicado", ["biblioteca"])).toBeNull();
    });

    test("estado destino inexistente", () => {
        expect(validarTransicion("en_desarrollo", "aprobado_por_mi", ["sistema"])).toBe("El estado destino no existe");
    });

    test("siguientes estados del director en version final", () => {
        expect(siguientesEstados("version_final", ["director_carrera"]).sort()).toEqual(["revision_oponente", "sustentacion_programada"]);
    });
});
