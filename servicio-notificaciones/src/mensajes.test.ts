import { describe, expect, test } from "bun:test";
import { mensajeDe } from "./mensajes";

const evento = (tipo: string, datos: Record<string, unknown>) =>
    ({ id: "1", tipo, fecha: "", correlacion_id: "", actor: { id: 1, nombre: "Ana" }, trabajo_id: 1, datos });

describe("mensajes", () => {
    test("alerta de similitud", () => {
        expect(mensajeDe(evento("similitud.registrada", { porcentaje: 15, umbral: 10, excede: true }))).toContain("supera");
    });
    test("los textos no llevan dos puntos ni punto y coma", () => {
        const texto = mensajeDe(evento("trabajo.estado_cambiado", { hacia: "en_desarrollo" }))!;
        expect(texto).not.toMatch(/[:;]/);
    });
    test("evento desconocido no genera aviso", () => {
        expect(mensajeDe(evento("otro.evento", {}))).toBeNull();
    });
    test("avisa los dos revisores asignados", () => {
        const revisores = [{ nombre: "Kevin Chuquitarco" }, { nombre: "Gabriel Narváez" }];
        expect(mensajeDe(evento("trabajo.revisores_asignados", { revisores }))).toBe("Se asignaron como revisores a Kevin Chuquitarco y Gabriel Narváez");
    });
    test("al cerrar el acta avisa la nota final", () => {
        expect(mensajeDe(evento("trabajo.estado_cambiado", { hacia: "calificado", nota_final: 16.9 }))).toBe("El trabajo fue calificado con 16,90 sobre 20");
    });
});
