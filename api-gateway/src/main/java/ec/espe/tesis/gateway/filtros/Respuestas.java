package ec.espe.tesis.gateway.filtros;

import java.nio.charset.StandardCharsets;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.server.reactive.ServerHttpResponse;
import org.springframework.web.server.ServerWebExchange;

import reactor.core.publisher.Mono;

// Respuestas de error en JSON con el mismo formato que los microservicios
final class Respuestas {

    private Respuestas() {
    }

    static Mono<Void> error(ServerWebExchange exchange, HttpStatus estado, String mensaje) {
        ServerHttpResponse respuesta = exchange.getResponse();
        respuesta.setStatusCode(estado);
        respuesta.getHeaders().setContentType(MediaType.APPLICATION_JSON);
        String cuerpo = "{\"mensaje\":\"" + mensaje + "\"}";
        return respuesta.writeWith(Mono.just(respuesta.bufferFactory().wrap(cuerpo.getBytes(StandardCharsets.UTF_8))));
    }
}
