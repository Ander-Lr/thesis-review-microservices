package ec.espe.tesis.gateway.controlador;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

// Reune en un solo enlace la documentacion OpenAPI de los microservicios
// Solo existe en desarrollo igual que el Swagger de cada servicio
@RestController
public class DocumentacionController {

    private final boolean activa;

    public DocumentacionController(@Value("${gateway.entorno}") String entorno) {
        this.activa = "development".equals(entorno);
    }

    @GetMapping({ "/docs", "/docs/" })
    public ResponseEntity<Resource> documentacion() {
        if (!activa) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
        return ResponseEntity.ok().contentType(MediaType.TEXT_HTML)
                .body(new ClassPathResource("documentacion/index.html"));
    }
}
