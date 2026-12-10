package ec.espe.tesis.gateway;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.reactive.server.WebTestClient;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class GatewayTests {

    @Value("${local.server.port}")
    private int puerto;

    private WebTestClient cliente;

    @BeforeEach
    void preparar() {
        cliente = WebTestClient.bindToServer().baseUrl("http://localhost:" + puerto).build();
    }

    @Test
    void rutaProtegidaSinTokenResponde401() {
        cliente.get().uri("/api/trabajos").exchange().expectStatus().isUnauthorized();
    }

    @Test
    void tokenFalsoResponde401() {
        cliente.get().uri("/api/trabajos").header("Authorization", "Bearer abc.def.ghi")
                .exchange().expectStatus().isUnauthorized();
    }

    @Test
    void rutaInexistenteResponde404() {
        cliente.get().uri("/no/existe").header("Authorization", "Bearer x").exchange().expectStatus().isUnauthorized();
        cliente.get().uri("/no-encontrada").exchange().expectStatus().isNotFound();
    }

    @Test
    void respuestaIncluyeCabecerasDeSeguridad() {
        cliente.get().uri("/").exchange().expectHeader().exists("X-Correlation-Id")
                .expectHeader().valueEquals("X-Content-Type-Options", "nosniff");
    }
}
