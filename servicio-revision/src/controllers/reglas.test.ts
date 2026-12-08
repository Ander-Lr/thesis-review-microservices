import { describe, expect, test } from "bun:test";
import { bloqueanAprobacion, puedeVer, rolDictamen, validarCambioEstado } from "./reglas";

const obs = (estado: string, severidad = "mayor", visibilidad = "todos") => ({ estado, severidad, visibilidad, autor: { id: 3, rol: "tutor" } });

describe("reglas de revisión", () => {
    test("el estudiante atiende indicando la versión", () => {
        expect(validarCambioEstado(obs("abierta"), "atendida", ["estudiante"], 1, 2)).toBeNull();
        expect(validarCambioEstado(obs("abierta"), "atendida", ["estudiante"], 1)).not.toBeNull();
    });

    test("el estudiante no puede verificar", () => {
        expect(validarCambioEstado(obs("atendida"), "verificada", ["estudiante"], 1)).not.toBeNull();
    });

    test("el autor verifica o reabre", () => {
        expect(validarCambioEstado(obs("atendida"), "verificada", ["oponente"], 3)).toBeNull();
        expect(validarCambioEstado(obs("atendida"), "reabierta", ["oponente"], 3)).toBeNull();
    });

    test("el canal privado no lo ve el estudiante", () => {
        expect(puedeVer(obs("abierta", "menor", "docentes"), ["estudiante"])).toBe(false);
        expect(puedeVer(obs("abierta", "menor", "docentes"), ["oponente"])).toBe(true);
    });

    test("observaciones graves bloquean la aprobación", () => {
        expect(bloqueanAprobacion([obs("abierta", "critica"), obs("verificada", "mayor"), obs("abierta", "menor")])).toBe(1);
    });

    test("el dictamen depende del estado del trabajo", () => {
        expect(rolDictamen("en_revision_tutor", ["tutor"])).toBe("tutor");
        expect(rolDictamen("en_desarrollo", ["tutor"])).toBeNull();
        expect(rolDictamen("revision_oponente", ["oponente"])).toBe("oponente");
    });
});
