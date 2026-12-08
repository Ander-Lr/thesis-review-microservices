import { CircuitBreaker, ErrorNegocio } from "../config/circuito";
import type { Usuario } from "../config/seguridad";

// Comunicacion sincrona con el servicio de trabajos protegida por Circuit Breaker
const URL_TRABAJOS = process.env.TRABAJOS_URL ?? "http://localhost:3001";
const circuito = new CircuitBreaker("trabajos");

export type Participantes = {
    id: number;
    titulo: string;
    carrera_id: number;
    estado: string;
    estudiantes: { id: number; nombre: string }[];
    asignaciones: { rol: string; docente_id: number; docente_nombre: string }[];
    mis_roles: string[];
};

export function participantes(trabajoId: number, usuario: Usuario): Promise<Participantes> {
    return circuito.ejecutar(async () => {
        const respuesta = await fetch(`${URL_TRABAJOS}/api/trabajos/${trabajoId}/participantes`, {
            headers: { Authorization: `Bearer ${usuario.token}` },
            signal: AbortSignal.timeout(3000),
        });
        if (respuesta.status === 403 || respuesta.status === 404) {
            const cuerpo = (await respuesta.json().catch(() => ({}))) as { mensaje?: string };
            throw new ErrorNegocio(respuesta.status, cuerpo.mensaje ?? "Sin acceso al trabajo");
        }
        if (!respuesta.ok) throw new Error(`Trabajos respondió ${respuesta.status}`);
        return (await respuesta.json()) as Participantes;
    });
}
