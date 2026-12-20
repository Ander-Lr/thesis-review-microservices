import { describe, expect, test } from "bun:test";
import { motivoEquipoFijo, requisitoPendiente, siguientesEstados, validarTransicion } from "./ciclo_vida";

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

    test("la sustentacion exige los dos revisores", () => {
        expect(requisitoPendiente("sustentacion_programada", { revisores: 1 })).not.toBeNull();
        expect(requisitoPendiente("sustentacion_programada", { revisores: 2 })).toBeNull();
        expect(requisitoPendiente("revision_oponente", { revisores: 0 })).toBeNull();
    });

    test("con el acta cerrada no se cambia el equipo del trabajo", () => {
        expect(motivoEquipoFijo("sustentacion_programada")).toBeNull();
        expect(motivoEquipoFijo("calificado")).not.toBeNull();
        expect(motivoEquipoFijo("expediente_enviado")).not.toBeNull();
        expect(motivoEquipoFijo("publicado")).not.toBeNull();
    });

    test("solo se cierra la calificación con todas las notas", () => {
        expect(requisitoPendiente("calificado", { revisores: 2, calificacionCompleta: false })).not.toBeNull();
        expect(requisitoPendiente("calificado", { revisores: 2, calificacionCompleta: true })).toBeNull();
    });

    test("siguientes estados del director en version final", () => {
        expect(siguientesEstados("version_final", ["director_carrera"]).sort()).toEqual(["revision_oponente", "sustentacion_programada"]);
    });
});
