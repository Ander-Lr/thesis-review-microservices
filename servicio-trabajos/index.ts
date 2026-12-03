import fastify from "fastify";
import { fileURLToPath } from "node:url";
import { crearTablas } from "./src/config/database";
import { iniciarOutbox } from "./src/config/eventos";
import { iniciarConsumidores } from "./src/consumidores";
import { manejarErrores, trabajoRouter } from "./src/routes/trabajo.router";

const PORT = Number(process.env.PORT) || 3000;
const app = fastify({ logger: true, bodyLimit: 1024 * 1024 });

// El identificador de correlacion viaja en cada respuesta y en cada evento
app.addHook("onRequest", async (request, reply) => {
    if (!request.headers["x-correlation-id"]) request.headers["x-correlation-id"] = crypto.randomUUID();
    reply.header("X-Correlation-Id", request.headers["x-correlation-id"]);
});

if (process.env.ENVIRONMENT === "development") {
    await app.register(import("@fastify/swagger"), {
        mode: "static",
        specification: { path: fileURLToPath(new URL("./openapi.yaml", import.meta.url)), baseDir: fileURLToPath(new URL(".", import.meta.url)) },
    });
    await app.register(import("@fastify/swagger-ui"), {
        routePrefix: "/docs/trabajos",
        uiConfig: { url: "/openapi/trabajos.json" },
    });
    app.get("/openapi/trabajos.json", { schema: { hide: true } }, async () => app.swagger());
}

app.setErrorHandler(manejarErrores);
app.register(trabajoRouter, { prefix: "/api" });
app.get("/salud", async () => ({ estado: "activo", servicio: "trabajos" }));

const iniciar = async () => {
    try {
        await crearTablas();
        iniciarOutbox();
        iniciarConsumidores();
        await app.listen({ port: PORT, host: "0.0.0.0" });
        console.log(`Servicio de trabajos en el puerto ${PORT}`);
    } catch (error) {
        app.log.error(error);
        process.exit(1);
    }
};
iniciar();
