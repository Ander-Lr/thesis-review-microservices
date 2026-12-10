package ec.espe.tesis.gateway.filtros;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;

import reactor.core.publisher.Mono;

// Control de trafico con ventana fija de un minuto por usuario o por IP
// Protege a los servicios de abusos y ataques de fuerza bruta contra el inicio de sesion
@Component
public class LimiteSolicitudesFiltro implements GlobalFilter, Ordered {

    private final int limite;
    private final Map<String, AtomicInteger> contadores = new ConcurrentHashMap<>();
    private volatile long minutoActual = minuto();

    public LimiteSolicitudesFiltro(@Value("${gateway.limite-solicitudes-minuto}") int limite) {
        this.limite = limite;
    }

    private static long minuto() {
        return System.currentTimeMillis() / 60000;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        long ahora = minuto();
        if (ahora != minutoActual) {
            contadores.clear();
            minutoActual = ahora;
        }
        String usuario = exchange.getAttribute(AutenticacionFiltro.ATRIBUTO_USUARIO);
        var direccion = exchange.getRequest().getRemoteAddress();
        String clave = usuario != null ? "u" + usuario
                : "ip" + (direccion != null ? direccion.getAddress().getHostAddress() : "desconocida");
        // El inicio de sesion tiene un limite menor
        int permitido = exchange.getRequest().getPath().value().startsWith("/api/auth/login") ? 20 : limite;

        if (contadores.computeIfAbsent(clave, c -> new AtomicInteger()).incrementAndGet() > permitido) {
            exchange.getResponse().getHeaders().set("Retry-After", "60");
            return Respuestas.error(exchange, HttpStatus.TOO_MANY_REQUESTS, "Demasiadas solicitudes, espere un minuto");
        }
        return chain.filter(exchange);
    }

    @Override
    public int getOrder() {
        return -100;
    }
}
