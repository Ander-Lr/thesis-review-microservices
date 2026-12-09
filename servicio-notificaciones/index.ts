import fastify from "fastify";
import { crearTablas } from "./src/config/database";
import { consumir } from "./src/config/eventos";
import { enviarInmediatos, enviarResumenes, procesarEvento } from "./src/controllers/notificacion.controller";
import { notificacionRouter } from "./src/routes/notificacion.router";

const PORT = Number(process.env.PORT) || 3000;
const RESUMEN_MINUTOS = Number(process.env.RESUMEN_CADA_MINUTOS ?? 1440);
const app = fastify({ logger: true });

app.setErrorHandler((error: any, request, reply) => {
    if (error?.validation) return reply.code(400).send({ mensaje: "Datos inválidos" });
    request.log.error(error);
    return reply.code(500).send({ mensaje: "Error interno del servicio de notificaciones" });
});
app.register(notificacionRouter, { prefix: "/api" });
app.get("/salud", async () => ({ estado: "activo", servicio: "notificaciones" }));

const iniciar = async () => {
    try {
        await crearTablas();
        // Escucha todos los eventos del sistema
        consumir("notificaciones.eventos", ["#"], procesarEvento);
        setInterval(() => enviarInmediatos().catch(() => {}), 5000);
        setInterval(() => enviarResumenes().catch(() => {}), RESUMEN_MINUTOS * 60 * 1000);
        await app.listen({ port: PORT, host: "0.0.0.0" });
        console.log(`Servicio de notificaciones en el puerto ${PORT}`);
    } catch (error) {
        app.log.error(error);
        process.exit(1);
    }
};
iniciar();
