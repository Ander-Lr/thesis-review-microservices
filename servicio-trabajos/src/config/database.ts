import { SQL } from "bun";

export const db = new SQL(process.env.DATABASE_URL ?? "postgres://trabajos:trabajos_dev@localhost:5432/trabajos");

export async function crearTablas() {
    await db.unsafe(`
        CREATE TABLE IF NOT EXISTS trabajos (
            id SERIAL PRIMARY KEY,
            titulo VARCHAR(300) NOT NULL,
            carrera_id INT NOT NULL,
            periodo VARCHAR(20) NOT NULL,
            nrc VARCHAR(20),
            estado VARCHAR(30) NOT NULL DEFAULT 'perfil_aprobado',
            creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        -- Area de conocimiento del tema; se agrega aparte para bases creadas antes de este cambio
        ALTER TABLE trabajos ADD COLUMN IF NOT EXISTS area VARCHAR(10);
        CREATE TABLE IF NOT EXISTS estudiantes_trabajo (
            trabajo_id INT NOT NULL REFERENCES trabajos(id),
            usuario_id INT NOT NULL,
            nombre VARCHAR(120) NOT NULL,
            correo VARCHAR(120) NOT NULL,
            PRIMARY KEY (trabajo_id, usuario_id)
        );
        CREATE TABLE IF NOT EXISTS asignaciones (
            id SERIAL PRIMARY KEY,
            trabajo_id INT NOT NULL REFERENCES trabajos(id),
            rol VARCHAR(20) NOT NULL,
            docente_id INT NOT NULL,
            docente_nombre VARCHAR(120) NOT NULL,
            docente_correo VARCHAR(120) NOT NULL,
            vigente BOOLEAN NOT NULL DEFAULT true,
            asignado_por INT NOT NULL,
            fecha TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE TABLE IF NOT EXISTS transiciones (
            id SERIAL PRIMARY KEY,
            trabajo_id INT NOT NULL REFERENCES trabajos(id),
            desde VARCHAR(30) NOT NULL,
            hacia VARCHAR(30) NOT NULL,
            usuario_id INT,
            usuario_nombre VARCHAR(120),
            motivo TEXT,
            fecha TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        -- Una calificación por docente y componente de la rúbrica; se corrige hasta que el trabajo queda calificado
        CREATE TABLE IF NOT EXISTS calificaciones (
            id SERIAL PRIMARY KEY,
            trabajo_id INT NOT NULL REFERENCES trabajos(id),
            componente VARCHAR(10) NOT NULL CHECK (componente IN ('escrito', 'oral')),
            docente_id INT NOT NULL,
            docente_nombre VARCHAR(120) NOT NULL,
            puntajes JSONB NOT NULL,
            nota NUMERIC(5,2) NOT NULL,
            observacion TEXT,
            actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
            UNIQUE (trabajo_id, componente, docente_id)
        );
        CREATE TABLE IF NOT EXISTS outbox (
            id UUID PRIMARY KEY,
            tipo VARCHAR(60) NOT NULL,
            contenido JSONB NOT NULL,
            enviado BOOLEAN NOT NULL DEFAULT false,
            creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE TABLE IF NOT EXISTS eventos_procesados (
            id UUID PRIMARY KEY,
            fecha TIMESTAMPTZ NOT NULL DEFAULT now()
        );
    `);
}
