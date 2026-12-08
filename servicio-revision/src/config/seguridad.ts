import { createRemoteJWKSet, jwtVerify } from "jose";
import type { FastifyReply, FastifyRequest } from "fastify";

export type Usuario = {
    id: number;
    nombre: string;
    correo: string;
    carrera_id: number | null;
    roles: string[];
    token: string;
};

declare module "fastify" {
    interface FastifyRequest {
        usuario: Usuario;
    }
}

// Cada servicio valida el token por su cuenta y no confia en la red interna
const JWKS = createRemoteJWKSet(new URL(process.env.JWKS_URL ?? "http://localhost:8001/api/auth/jwks"));

export async function autenticar(request: FastifyRequest, reply: FastifyReply) {
    const cabecera = request.headers.authorization ?? "";
    if (!cabecera.startsWith("Bearer ")) {
        return reply.code(401).send({ mensaje: "Falta el token de acceso" });
    }
    const token = cabecera.slice(7);
    try {
        const { payload } = await jwtVerify(token, JWKS, {
            issuer: "servicio-identidad",
            audience: "sistema-tesis",
            algorithms: ["RS256"],
        });
        request.usuario = {
            id: Number(payload.sub),
            nombre: String(payload.nombre),
            correo: String(payload.correo),
            carrera_id: (payload.carrera_id as number | null) ?? null,
            roles: (payload.roles as string[]) ?? [],
            token,
        };
    } catch {
        return reply.code(401).send({ mensaje: "Token inválido o expirado" });
    }
}
