package ec.espe.tesis.gateway;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.reactive.server.WebTestClient;
import org.springframework.web.server.ResponseStatusException;

import ec.espe.tesis.gateway.controlador.DocumentacionController;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "gateway.entorno=development")
class DocumentacionTests {

    @Value("${local.server.port}")
    private int puerto;

    @Test
    void enDesarrolloMuestraLaDocumentacionSinToken() {
        String pagina = WebTestClient.bindToServer().baseUrl("http://localhost:" + puerto).build()
                .get().uri("/docs").exchange().expectStatus().isOk()
                .expectBody(String.class).returnResult().getResponseBody();
        assertTrue(pagina.contains("/openapi/trabajos.json"));
    }

    @Test
    void enProduccionNoExiste() {
        var error = assertThrows(ResponseStatusException.class,
                () -> new DocumentacionController("production").documentacion());
        assertEquals(HttpStatus.NOT_FOUND, error.getStatusCode());
    }
}
