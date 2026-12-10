package ec.espe.tesis.gateway.filtros;

import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.Ordered;
import org.springframework.http.HttpHeaders;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.server.WebFilter;
import org.springframework.web.server.WebFilterChain;

import reactor.core.publisher.Mono;

// Asigna un identificador de correlacion a cada solicitud y registra su resultado
// Tambien agrega cabeceras de seguridad a todas las respuestas
// Es un WebFilter para aplicarse incluso a las rutas propias del gateway
@Component
public class CorrelacionFiltro implements WebFilter, Ordered {

    public static final String CABECERA = "X-Correlation-Id";
    private static final Logger LOG = LoggerFactory.getLogger(CorrelacionFiltro.class);

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, WebFilterChain chain) {
        long inicio = System.currentTimeMillis();
        // El identificador siempre lo genera el gateway para que el cliente no lo falsifique
        String id = UUID.randomUUID().toString();
        ServerHttpRequest solicitud = exchange.getRequest().mutate()
                .headers(h -> h.set(CABECERA, id))
                .build();

        HttpHeaders cabeceras = exchange.getResponse().getHeaders();
        cabeceras.set(CABECERA, id);
        cabeceras.set("X-Content-Type-Options", "nosniff");
        cabeceras.set("X-Frame-Options", "DENY");
        cabeceras.set("Referrer-Policy", "no-referrer");
        cabeceras.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");

        return chain.filter(exchange.mutate().request(solicitud).build())
                .doFinally(senal -> LOG.info("{} {} {} {} {}ms usuario {}",
                        id,
                        solicitud.getMethod(),
                        solicitud.getPath(),
                        exchange.getResponse().getStatusCode(),
                        System.currentTimeMillis() - inicio,
                        exchange.getAttributeOrDefault(AutenticacionFiltro.ATRIBUTO_USUARIO, "anonimo")));
    }

    @Override
    public int getOrder() {
        return -300;
    }
}
