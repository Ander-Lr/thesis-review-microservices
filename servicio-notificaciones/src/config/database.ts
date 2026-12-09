import { SQL } from "bun";

export const db = new SQL(process.env.DATABASE_URL ?? "postgres://notificaciones:notificaciones_dev@localhost:5432/notificaciones");

export async function crearTablas() {
    await db.unsafe(`
        CREATE TABLE IF NOT EXISTS participantes (
            trabajo_id INT NOT NULL,
            usuario_id INT NOT NULL,
            rol VARCHAR(20) NOT NULL,
            nombre VARCHAR(120) NOT NULL,
            correo VARCHAR(120) NOT NULL,
            PRIMARY KEY (trabajo_id, usuario_id, rol)
        );
        CREATE TABLE IF NOT EXISTS trabajos (
            trabajo_id INT PRIMARY KEY,
            titulo VARCHAR(300) NOT NULL
        );
        CREATE TABLE IF NOT EXISTS preferencias (
            usuario_id INT PRIMARY KEY,
            modo VARCHAR(20) NOT NULL DEFAULT 'inmediato'
        );
        CREATE TABLE IF NOT EXISTS notificaciones (
            id SERIAL PRIMARY KEY,
            evento_id UUID NOT NULL,
            usuario_id INT NOT NULL,
            correo VARCHAR(120) NOT NULL,
            trabajo_id INT,
            tipo VARCHAR(60) NOT NULL,
            mensaje TEXT NOT NULL,
            leida BOOLEAN NOT NULL DEFAULT false,
            correo_enviado BOOLEAN NOT NULL DEFAULT false,
            fecha TIMESTAMPTZ NOT NULL DEFAULT now(),
            UNIQUE (evento_id, usuario_id)
        );
    `);
}
