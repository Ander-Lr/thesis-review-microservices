import { CircuitBreaker, ErrorNegocio } from "../config/circuito";
import type { PerfilArea } from "../dominio/revisores";

// Areas de conocimiento y perfiles de docentes, protegidos por Circuit Breaker igual que identidad
const URL_ACADEMICO = process.env.ACADEMICO_URL ?? "http://localhost:8002";
const circuito = new CircuitBreaker("academico");

export type Area = { codigo: string; nombre: string };

function consultar<T>(token: string, ruta: string): Promise<T> {
    return circuito.ejecutar(async () => {
        const respuesta = await fetch(`${URL_ACADEMICO}/api${ruta}`, {
            headers: { Authorization: `Bearer ${token}` },
            signal: AbortSignal.timeout(3000),
        });
        if (respuesta.status === 403) throw new ErrorNegocio(403, "No tiene permiso para consultar las áreas");
        if (!respuesta.ok) throw new Error(`Académico respondió ${respuesta.status}`);
        return (await respuesta.json()) as T;
    });
}

export const listarAreas = (token: string) => consultar<Area[]>(token, "/areas");

export const perfilesDocentes = (token: string) => consultar<PerfilArea[]>(token, "/docentes/perfiles");
