import fastify from "fastify";
import { fileURLToPath } from "node:url";
import { conectar } from "./src/config/database";
import { iniciarOutbox } from "./src/config/eventos";
import { iniciarConsumidores } from "./src/consumidores";
import { manejarErrores, revisionRouter } from "./src/routes/revision.router";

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
        routePrefix: "/docs/revision",
        uiConfig: { url: "/openapi/revision.json" },
    });
    app.get("/openapi/revision.json", { schema: { hide: true } }, async () => app.swagger());
}

app.setErrorHandler(manejarErrores);
app.register(revisionRouter, { prefix: "/api" });
app.get("/salud", async () => ({ estado: "activo", servicio: "revision" }));

const iniciar = async () => {
    try {
        await conectar();
        iniciarOutbox();
        iniciarConsumidores();
        await app.listen({ port: PORT, host: "0.0.0.0" });
        console.log(`Servicio de revisión en el puerto ${PORT}`);
    } catch (error) {
        app.log.error(error);
        process.exit(1);
    }
};
iniciar();
