package ec.espe.tesis.gateway.filtros;

import java.net.MalformedURLException;
import java.net.URI;
import java.util.List;
import java.util.Set;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.jwk.source.JWKSource;
import com.nimbusds.jose.jwk.source.JWKSourceBuilder;
import com.nimbusds.jose.proc.JWSVerificationKeySelector;
import com.nimbusds.jose.proc.SecurityContext;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.proc.DefaultJWTClaimsVerifier;
import com.nimbusds.jwt.proc.DefaultJWTProcessor;

import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;

// Centraliza la autenticacion
// Valida firma, emisor, audiencia y vencimiento del token antes de enrutar
// Los microservicios vuelven a validar el token porque no confian en la red interna
@Component
public class AutenticacionFiltro implements GlobalFilter, Ordered {

    public static final String ATRIBUTO_USUARIO = "usuario";

    private static final List<String> RUTAS_PUBLICAS = List.of(
            "/api/auth/login", "/api/auth/jwks", "/docs/", "/openapi/", "/fallback", "/no-encontrada");

    private final DefaultJWTProcessor<SecurityContext> procesador = new DefaultJWTProcessor<>();

    public AutenticacionFiltro(@Value("${gateway.jwks-url}") String jwksUrl) throws MalformedURLException {
        JWKSource<SecurityContext> claves = JWKSourceBuilder.create(URI.create(jwksUrl).toURL()).retrying(true).build();
        procesador.setJWSKeySelector(new JWSVerificationKeySelector<>(JWSAlgorithm.RS256, claves));
        procesador.setJWTClaimsSetVerifier(new DefaultJWTClaimsVerifier<>(
                "sistema-tesis",
                new JWTClaimsSet.Builder().issuer("servicio-identidad").build(),
                Set.of("sub", "exp", "iat")));
    }

    private static boolean esPublica(String ruta) {
        return ruta.equals("/") || RUTAS_PUBLICAS.stream().anyMatch(ruta::startsWith);
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        String ruta = exchange.getRequest().getPath().value();
        if (esPublica(ruta)) {
            return chain.filter(exchange);
        }
        String cabecera = exchange.getRequest().getHeaders().getFirst("Authorization");
        if (cabecera == null || !cabecera.startsWith("Bearer ")) {
            return Respuestas.error(exchange, HttpStatus.UNAUTHORIZED, "Inicie sesión para continuar");
        }
        String token = cabecera.substring(7);

        // La verificacion puede descargar las claves, por eso corre fuera del hilo de eventos
        return Mono.fromCallable(() -> procesador.process(token, null))
                .subscribeOn(Schedulers.boundedElastic())
                .flatMap(datos -> {
                    exchange.getAttributes().put(ATRIBUTO_USUARIO, datos.getSubject());
                    return chain.filter(exchange);
                })
                .onErrorResume(error -> exchange.getResponse().isCommitted()
                        ? Mono.error(error)
                        : Respuestas.error(exchange, HttpStatus.UNAUTHORIZED, "Sesión inválida o expirada"));
    }

    @Override
    public int getOrder() {
        return -200;
    }
}
