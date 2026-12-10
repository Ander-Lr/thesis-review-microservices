package ec.espe.tesis.gateway.controlador;

import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class GatewayController {

    @GetMapping("/")
    public Map<String, Object> inicio() {
        return Map.of(
                "aplicacion", "API Gateway del sistema de revisión de tesis",
                "estado", "activo",
                "servicios", Map.of(
                        "identidad", "/api/auth",
                        "academico", "/api/carreras",
                        "trabajos", "/api/trabajos",
                        "documentos", "/api/documentos",
                        "revision", "/api/revisiones",
                        "notificaciones", "/api/notificaciones",
                        "auditoria", "/api/auditoria"));
    }

    // Respuesta del Circuit Breaker cuando un microservicio falla o esta caido
    @RequestMapping("/fallback")
    @ResponseStatus(HttpStatus.SERVICE_UNAVAILABLE)
    public Map<String, Object> fallback() {
        return Map.of("mensaje", "El servicio no está disponible, intente en unos segundos");
    }

    @RequestMapping("/no-encontrada")
    @ResponseStatus(HttpStatus.NOT_FOUND)
    public Map<String, Object> noEncontrada() {
        return Map.of("mensaje", "La ruta solicitada no existe");
    }
}
