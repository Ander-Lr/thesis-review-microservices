import { CircuitBreaker, ErrorNegocio } from "../config/circuito";

// Comunicacion sincrona con el servicio de identidad protegida por Circuit Breaker
const URL_IDENTIDAD = process.env.IDENTIDAD_URL ?? "http://localhost:8001";
const circuito = new CircuitBreaker("identidad");

export type Persona = { id: number; nombre: string; correo: string; tipo: string };

export function buscarPersonas(token: string, tipo: "estudiante" | "docente"): Promise<Persona[]> {
    return circuito.ejecutar(async () => {
        const respuesta = await fetch(`${URL_IDENTIDAD}/api/usuarios?tipo=${tipo}`, {
            headers: { Authorization: `Bearer ${token}` },
            signal: AbortSignal.timeout(3000),
        });
        if (respuesta.status === 403) throw new ErrorNegocio(403, "No tiene permiso para consultar personas");
        if (!respuesta.ok) throw new Error(`Identidad respondió ${respuesta.status}`);
        return (await respuesta.json()) as Persona[];
    });
}
