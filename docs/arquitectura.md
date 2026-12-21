# Arquitectura del sistema de revisión de tesis ESPE

Este documento explica cómo se construyó el sistema y por qué. Sigue el orden de los temas de la Unidad 2 de Arquitectura de Software (Chuquitarco, 2026): primero se descompone el problema por dominio, luego se definen las APIs, se implementan los servicios en contenedores, se resuelve la comunicación y la consistencia de datos, se automatiza la entrega y por último se estima el costo en la nube.

## 1. Del monolito a los microservicios

Un sistema de este tipo podría construirse como un monolito, con un solo código, una sola base de datos y un solo despliegue. El problema aparece en las semanas de entrega. Unos 4.400 documentos por semana llegan juntos y la conversión a PDF consume mucha CPU. En un monolito habría que escalar toda la aplicación para atender solo esa parte, y un fallo en el envío de correos podría tumbar la carga de documentos.

Por eso se eligió la **descomposición por dominio de negocio (DDD)**. Se descartó la descomposición por capas, que según la unidad acopla los cambios y no permite despliegues independientes. Las diez capacidades de los requerimientos se agruparon en **contextos delimitados** según qué datos y qué reglas comparten.

| Contexto delimitado | Microservicio | Requerimientos | Tecnología | Base de datos |
|---|---|---|---|---|
| Identidad y acceso | servicio-identidad | RF‑01, RF‑02, RF‑03, RNF‑07 | Python FastAPI | PostgreSQL `identidad` |
| Estructura académica | servicio-academico | RF‑05, RF‑06 | Python FastAPI | PostgreSQL `academico` |
| Trabajos y asignaciones | servicio-trabajos | RF‑11, RF‑12, RF‑13, RF‑15 | Bun Fastify GraphQL | PostgreSQL `trabajos` |
| Documentos y versiones | servicio-documentos y procesador-documentos | RF‑17 a RF‑23, RF‑32, RNF‑11, RNF‑12 | Python FastAPI | PostgreSQL `documentos` y volumen cifrado |
| Revisión y observaciones | servicio-revision | RF‑24 a RF‑31, RF‑33 | Bun Fastify | MongoDB `revision` |
| Notificaciones | servicio-notificaciones | RF‑44 | Bun Fastify | PostgreSQL `notificaciones` |
| Auditoría | servicio-auditoria | RF‑46, RNF‑13 | Python FastAPI | PostgreSQL `auditoria` |

Los contextos de temas y perfiles, evaluación y sustentación, y expediente y repositorio (RF‑07 a RF‑10 y RF‑34 a RF‑43, de prioridad Media y Baja) quedan como servicios futuros. La máquina de estados ya contempla sus estados, así que al agregarlos no hay que cambiar el núcleo. Esta es la misma idea del **patrón Strangler**: el sistema crece servicio por servicio sin reemplazar lo que ya funciona.

Se usan tres lenguajes (Python, TypeScript con Bun y Java) para mostrar la **autonomía tecnológica** de cada servicio. La revisión usa **MongoDB** porque una observación con su hilo de respuestas e historial es un documento natural. El resto usa **PostgreSQL** porque sus datos son relacionales.

## 2. Vista general

```mermaid
flowchart LR
    N[Navegador] -->|HTTPS| F[frontend nginx]
    F -->|/api| G[API Gateway<br/>JWT, límite, correlación<br/>Circuit Breaker, Retry]
    subgraph servicios [red servicios]
        G --> I[identidad]
        G --> A[académico]
        G --> T[trabajos]
        G --> D[documentos]
        G --> R[revisión]
        G --> NO[notificaciones]
        G --> AU[auditoría]
        D -. REST con Circuit Breaker .-> T
        D -. REST, si falla usa valores por defecto .-> A
        R -. REST con Circuit Breaker .-> T
        T -. REST con Circuit Breaker .-> I
    end
    subgraph datos [red datos]
        MQ[(RabbitMQ<br/>tesis.eventos)]
        P[(PostgreSQL<br/>una base por servicio)]
        M[(MongoDB)]
        W[procesador-documentos<br/>aislado]
    end
    T & D & R -->|eventos| MQ
    MQ --> T & D & R & NO & AU & W
```

Hay tres redes separadas. El navegador solo llega a `frontend` y al gateway. Los microservicios solo se alcanzan desde el gateway. Las bases y RabbitMQ solo se alcanzan desde los servicios. El procesador de documentos ni siquiera está en la red de servicios.

## 3. API Gateway

Cumple RNF‑09 y R‑10. Es el **único punto de entrada** y está construido con Spring Cloud Gateway, como en la práctica anterior.

* **Enrutamiento** de `/api/...` al servicio dueño de cada recurso.
* **Autenticación centralizada**: valida la firma RS256, el emisor, la audiencia y el vencimiento del token antes de enrutar. Descarga las claves públicas del JWKS del servicio de identidad.
* **Control de tráfico**: 300 solicitudes por minuto por usuario y 20 por minuto para el inicio de sesión.
* **Registro** de cada solicitud con un identificador de correlación que el gateway genera y propaga como `X-Correlation-Id`. El mismo identificador viaja dentro de cada evento (RNF‑20).
* **Resiliencia**: Circuit Breaker de Resilience4j por servicio, con respuesta 503 en JSON, y Retry automático en las lecturas (RNF‑14).
* **Cabeceras de seguridad** en todas las respuestas.

## 4. Diseño de APIs con enfoque API First

Se siguieron los ocho pasos de la unidad.

1. **Recursos** del dominio: trabajos, asignaciones, transiciones, versiones, observaciones, dictámenes, notificaciones.
2. **Operaciones** con GET, POST, PUT y PATCH. No hay DELETE sobre versiones, observaciones ni auditoría porque son registros que deben conservarse.
3. **Endpoints con sustantivos** y versionables, como `/api/trabajos/{id}/asignaciones`.
4. **Modelado de datos** con esquemas Pydantic en Python y JSON Schema en Fastify. Toda entrada se valida y se rechazan campos desconocidos.
5. **Códigos de respuesta**: 200, 201, 202 para la carga asíncrona, 400, 401, 403, 404, 409 para reglas de negocio, 422 para archivos rechazados y 503 cuando falla un servicio.
6. **Seguridad**: JWT firmado con RS256 más roles por contexto académico.
7. **Versionamiento**: el gateway permite publicar `/api/v2` en paralelo.
8. **Documentación OpenAPI**: los contratos de `servicio-trabajos` y `servicio-revision` se escribieron antes del código, en sus archivos `openapi.yaml`. Los servicios FastAPI generan el suyo. En modo desarrollo se ven todos juntos en `http://localhost:8080/docs`, y cada uno por separado en `/docs/{servicio}`.

**GraphQL** se usa donde aporta: la búsqueda de trabajos (RF‑15) en `POST /api/trabajos/graphql`. La pantalla de búsqueda pide solo los campos que muestra la tabla y obtiene estudiantes y tutor en una sola petición, sin sobrecarga ni falta de datos.

## 5. Comunicación entre servicios

**Síncrona (REST)** cuando el servicio necesita la respuesta para continuar. Por ejemplo, documentos pregunta a trabajos si el usuario participa en el trabajo antes de aceptar una carga. Cada llamada tiene tiempo límite, un reintento y un **Circuit Breaker** propio. Si el servicio académico no responde, documentos usa los parámetros por defecto de la Guía metodológica y la carga continúa. Así, la falla de un servicio no esencial no impide cargar versiones (RNF‑14).

**Asíncrona (RabbitMQ)** cuando otros servicios solo necesitan enterarse. Todos los eventos van al exchange `tesis.eventos` de tipo topic, con la misma forma: `id`, `tipo`, `fecha`, `correlacion_id`, `actor`, `trabajo_id` y `datos`.

| Evento | Lo publica | Lo consumen |
|---|---|---|
| trabajo.creado, trabajo.asignacion_registrada | trabajos | notificaciones, auditoría |
| trabajo.estado_cambiado | trabajos | documentos para la Saga, notificaciones, auditoría |
| version.cargada | documentos | procesador, trabajos, revisión, notificaciones, auditoría |
| version.pdf_listo, version.pdf_error | procesador | notificaciones, auditoría |
| dictamen.emitido | revisión | trabajos, notificaciones, auditoría |
| version.final_marcada, version.final_rechazada | documentos | trabajos, revisión, notificaciones, auditoría |
| observacion.*, similitud.registrada | revisión y documentos | notificaciones, auditoría |

Para cumplir **cero eventos perdidos** (RNF‑14 y RNF‑17) se combinan cuatro mecanismos.

* **Patrón Outbox**: el evento se guarda en la misma transacción que el cambio y un proceso aparte lo publica. Si RabbitMQ está caído, el evento espera en la tabla.
* **Mensajes persistentes** en colas durables, con confirmación del broker.
* **Consumidores idempotentes**: cada servicio registra los ids de eventos ya procesados.
* **Reintento y cola de fallidos**: un mensaje que falla se reintenta una vez y luego va a `eventos.fallidos` para revisarlo.

## 6. Datos y consistencia

Cada servicio es **dueño de su base**. En PostgreSQL cada servicio tiene su propia base y su propio usuario, y se revocó el acceso público, así que un servicio no puede ni conectarse a la base de otro (R‑09, RNF‑17).

Cuando un servicio necesita datos de otro, guarda una **copia local alimentada por eventos**. Notificaciones mantiene su lista de participantes por trabajo y auditoría la carrera de cada trabajo. Esto es **consistencia eventual**: la copia se actualiza unos milisegundos después, pero el servicio sigue funcionando aunque el dueño del dato esté caído.

### Saga de versión final por coreografía

Aprobar la versión final toca tres servicios. No existe una transacción distribuida, así que se usa una **Saga por coreografía**, sin orquestador: cada servicio reacciona al evento del anterior.

```mermaid
sequenceDiagram
    participant R as revisión
    participant T as trabajos
    participant D as documentos
    R->>T: dictamen.emitido aprobado
    T->>T: en_revision_tutor pasa a version_final
    T->>D: trabajo.estado_cambiado hacia version_final
    alt similitud dentro del umbral
        D->>D: marca la versión final y bloquea nuevas cargas
        D-->>T: version.final_marcada
    else similitud alta o sin registrar
        D-->>T: version.final_rechazada
        T->>T: compensación, vuelve a en_desarrollo
        D-->>R: version.final_rechazada
        R->>R: compensación, el dictamen queda anulado
    end
```

La prueba de punta a punta comprueba ambos caminos: con 15 % de similitud se ejecutan las dos compensaciones y con 6 % la versión queda final.

## 7. Ciclo de vida del trabajo

`servicio-trabajos/src/dominio/ciclo_vida.ts` implementa los nueve estados de la Figura 1 y la tabla de qué rol ejecuta cada transición (RF‑13). Algunas transiciones son solo del rol `sistema`, es decir, ocurren por eventos y no por un botón. Por ejemplo, nadie puede pasar un trabajo a versión final a mano: solo ocurre con un dictamen aprobado y la verificación de documentos. Cada cambio queda en el historial y genera un evento.

### Áreas de conocimiento y revisores

**Contexto.** Cada tesis tiene un área de conocimiento y la defienden dos revisores. Los revisores no se conocen al inicio. Se eligen según el tema y los títulos de cada docente.

**Decisión.** `servicio-academico` guarda el catálogo de áreas y los perfiles de los docentes:

* Cada área lleva su campo CINE‑F 2013 y, cuando existe, su código de la nomenclatura UNESCO, por ejemplo 1203.04 para inteligencia artificial o 3325 para telecomunicaciones.
* Ciberseguridad y DevOps no tienen un código UNESCO propio, así que solo llevan el campo CINE.
* Los títulos se guardan con el campo que dice el certificado de la SENESCYT. Los certificados mezclan CINE 2013 con la clasificación anterior, por eso ese campo se guarda tal cual y no como un código.
* Cada docente tiene un área principal y hasta tres secundarias, que el administrador puede ajustar.

**Carga docente.** El servicio también guarda el distributivo del periodo (202651): qué docente dicta cada NRC y el área de cada materia técnica. Las materias de ciencias básicas y formación general no cuentan. Se guarda además cuántos estudiantes de la UIC tutoriza cada docente. El administrador puede corregir el área de una materia, y eso cambia la afinidad de quien la dicta. Lo que un docente dicta en el periodo dice mejor en qué está fuerte que sus títulos, que pueden ser de hace años.

**Propuesta automática.** `servicio-trabajos/src/dominio/revisores.ts` arma la propuesta con una función pura y probada:

1. Ordena a los docentes de la carrera por afinidad con el área del trabajo:
   1. Quienes dictan este periodo una materia del área.
   2. Quienes tienen el área como principal por sus títulos.
   3. Quienes la tienen como secundaria.
   4. Al final, los que no tienen relación con el área. A estos no se los propone; solo el director puede elegirlos, con motivo.
2. Desempata por la carga de cada docente: tesis activas que revisa más estudiantes de la UIC que tutoriza. Después desempata por nombre.
3. Excluye al tutor, al oponente y a los estudiantes del trabajo.
4. Propone a los dos primeros que tengan afinidad.

**Confirmación del director.** El director de carrera ve a los candidatos con sus títulos y su carga, y acepta la propuesta o elige a otros. Si se aparta de la propuesta, debe escribir un motivo. El motivo viaja en el evento `trabajo.revisores_asignados` y queda en la auditoría. El servidor recalcula la propuesta al confirmar, así que el cliente no puede declarar como "según la propuesta" una elección que no lo es.

**Reglas.**

* Los revisores se asignan desde la versión final.
* El trabajo no puede pasar a sustentación programada sin los dos revisores.

### Calificación con la rúbrica UIC

`servicio-trabajos/src/dominio/calificacion.ts` define la rúbrica y el cálculo como funciones puras y probadas:

* **Trabajo escrito (60 %).** Lo califica el tutor, con cuatro criterios sobre 20 que pesan 25 % cada uno. Puede hacerlo desde que aprueba la versión final.
* **Exposición oral (40 %).** La califica cada revisor el día de la sustentación, con cinco aspectos sobre 4 cuya suma da la nota sobre 20. La nota oral es el promedio de los dos revisores vigentes; si se reemplaza a un revisor, su nota deja de contar.
* **Nota final** = escrito × 0,6 + oral × 0,4, sobre 20 y con dos decimales.

Mientras el acta está abierta, cada docente puede corregir su nota. Para que los revisores califiquen sin influirse, cada uno ve solo la suya y el director ve todas. El director cierra el acta pasando el trabajo a *Calificado*, y no puede hacerlo si falta alguna nota. Desde ese momento las notas ya no cambian, el estudiante ve su nota con el detalle por criterio, y la notificación del cambio de estado lleva la nota final.

## 8. Seguridad

Este apartado resume los controles desde el punto de vista de la ciberseguridad, siguiendo el principio de defensa en profundidad.

| Riesgo | Control implementado | Requerimiento |
|---|---|---|
| Suplantación de identidad | Inicio de sesión único contra el proveedor institucional, sin contraseñas propias, a través de un adaptador reemplazable por OpenID Connect | RF‑01, RNF‑07, RNF‑19 |
| Robo de contraseña de un docente | Segundo factor obligatorio para docentes, directores, biblioteca y administrador | RNF‑07 |
| Fuerza bruta | Bloqueo de 15 minutos tras 5 intentos fallidos y límite de 20 inicios de sesión por minuto en el gateway | RNF‑09 |
| Enumeración de cuentas | Mismo mensaje de error para una cuenta inexistente y una clave errónea | Propuesta |
| Tokens falsificados | JWT firmado con RS256. Solo identidad tiene la clave privada y los demás verifican con la pública | RNF‑08 |
| Movimiento lateral en la red | Cada microservicio vuelve a validar el token y los permisos. Hay tres redes separadas | RNF‑08 |
| Acceso entre carreras o trabajos | Roles por contexto en el token y roles por trabajo consultados a `trabajos` en cada operación | RF‑02, RF‑03, RNF‑08 |
| Archivos maliciosos | Lista blanca docx y zip, verificación de firma del archivo, rechazo de macros, objetos incrustados, ejecutables, rutas `..`, enlaces simbólicos y bombas zip, más análisis antimalware con adaptador (EICAR en la demo, ClamAV en producción) | RNF‑11 |
| LaTeX que ejecuta comandos | Rechazo de `\write18`, `\openin`, `\directlua` y rutas absolutas. La conversión corre en un proceso con límite de 120 s y 1 GB, en un contenedor de solo lectura, sin privilegios, sin la red de servicios y con límite de procesos | RNF‑12 |
| Robo del disco | Documentos cifrados con Fernet (AES‑128 y HMAC) y clave fuera del código | RNF‑10 |
| Alteración de versiones | Huella SHA‑256 por versión, verificable en la interfaz, y un trigger que impide modificar o borrar versiones incluso al superusuario | RF‑18, RNF‑22 |
| Borrado de evidencia | Bitácora solo de inserción, protegida por triggers contra UPDATE, DELETE y TRUNCATE y encadenada con hashes para detectar cualquier alteración | RNF‑13 |
| Inyección y XSS | Consultas parametrizadas, validación de esquemas, escape de HTML en el informe y política de contenido (CSP) en el frontend | Propuesta |
| Contenedores comprometidos | Usuario sin privilegios, sistema de archivos de solo lectura, `cap_drop ALL` y `no-new-privileges` | Propuesta |
| Exposición de datos personales | Minimización: el administrador no ve trabajos, el estudiante no ve el canal privado de docentes y biblioteca solo ve expedientes enviados | RNF‑21 |

**Pendiente para producción**: TLS entre todos los componentes (RNF‑10), por ejemplo con un balanceador con certificado y mTLS dentro de la red; claves en un gestor de secretos en lugar de `.env`; ClamAV en lugar del analizador de demostración; y separar el usuario dueño de la base de auditoría del usuario con el que corre el servicio.

## 9. Contenedores e implementación

Cada servicio tiene su **Dockerfile**: el código y sus dependencias se convierten en una **imagen** inmutable y esa imagen se ejecuta como **contenedor**. Los **volúmenes** guardan lo que debe sobrevivir a un reinicio: bases de datos, documentos cifrados y la clave de firma de tokens. `docker-compose.yml` levanta todo con un comando. El procesador de documentos se escala solo, con `docker compose up -d --scale procesador-documentos=3`, sin tocar los demás servicios (RNF‑02).

## 10. CI/CD

Cada servicio tiene su propio flujo en `.github/workflows`, que solo se activa cuando cambia su carpeta. Esto permite el despliegue independiente que pide RNF‑15. El flujo ejecuta las pruebas, y si fallan se detiene (RNF‑16). Si pasan y el cambio está en `main`, construye la imagen y la publica en el registro. El paso siguiente, el despliegue al clúster, depende del proveedor que se elija.

| Servicio | Pruebas automatizadas |
|---|---|
| api-gateway | 4 pruebas: rechazo sin token, token falso, ruta inexistente y cabeceras de seguridad |
| servicio-identidad | 4 pruebas: inicio de sesión, segundo factor, contexto ajeno y token alterado |
| servicio-trabajos | 6 pruebas de la máquina de estados |
| servicio-documentos | 9 pruebas de validación de archivos, PDF, prerrevisión y errores LaTeX |
| servicio-revision | 6 pruebas de reglas de observaciones y dictámenes |
| servicio-notificaciones | 3 pruebas de mensajes |
| Sistema completo | `pruebas/flujo_completo.py` con 36 comprobaciones de punta a punta a través del gateway |

## 11. Estimación de costos en la nube

Siguiendo la unidad, los requerimientos funcionales dan la carga: 3.500 trabajos activos, 1.000 sesiones concurrentes en el pico, unas 4.400 versiones por semana y 0,7 TB nuevos por periodo. Los no funcionales fijan la calidad: 99,5 % de disponibilidad, que exige al menos dos zonas, y PDF en 60 s, que exige procesadores escalables.

Los valores son **aproximados**, en dólares mensuales, con precios de referencia de AWS en una región de Estados Unidos bajo pago por uso. Deben confirmarse en la AWS Pricing Calculator antes de presentarlos como presupuesto.

| Componente | Recurso supuesto | USD por mes |
|---|---|---|
| Cómputo de microservicios | 3 nodos de 4 vCPU y 16 GB en Kubernetes administrado, más el plano de control | 470 |
| Procesadores en semanas de entrega | Hasta 6 instancias adicionales bajo demanda por unas 160 horas | 60 |
| PostgreSQL administrado | Instancia de 2 vCPU y 8 GB en dos zonas con 200 GB | 300 |
| MongoDB administrado | Clúster pequeño de 3 nodos | 60 |
| Mensajería | Broker RabbitMQ administrado pequeño | 120 |
| Almacenamiento de documentos | 1,5 TB acumulados por año en almacenamiento de objetos más respaldos | 45 |
| Balanceador de carga y certificado | Balanceador de aplicación | 25 |
| Transferencia saliente | Unos 1,5 TB al mes por visualización de PDF | 135 |
| Monitoreo y registros | Métricas, trazas y registros centralizados | 60 |
| **Total aproximado** | | **≈ 1.275** |

Con reservas de capacidad a un año para el cómputo y la base de datos, que tienen demanda estable, el costo baja entre 30 % y 40 %. Es un gasto **OpEx**. Como alternativa **CapEx**, tres servidores propios en el centro de datos de la ESPE evitarían el pago mensual, pero exigirían compra inicial, mantenimiento y planes de continuidad para llegar al 99,5 %.

## 12. Decisiones y simplificaciones de la demostración

* El **proveedor de identidad** es simulado: una clave y un código de segundo factor comunes. El adaptador se reemplaza por OpenID Connect sin cambiar el resto.
* La **conversión a PDF** de Word la hace LibreOffice sin interfaz, dentro del mismo proceso aislado y con un perfil temporal por documento, así el PDF se ve igual que en Word: tablas, cuadros de texto, numeración y estilos. Luego se sella cada página con la versión, la huella y el número de página. Si LibreOffice no está disponible, se usa la maqueta propia con ReportLab. LaTeX todavía usa esa maqueta; en producción se compilaría con una distribución TeX real.
* La **similitud** la registra el tutor a mano, según la pregunta abierta de los requerimientos sobre la integración con la herramienta institucional.
* El **traslado de observaciones** (RF‑29) las mueve a la nueva versión y las marca como ubicación por confirmar. Todavía no se busca el fragmento en el texto nuevo.
* El **correo institucional** está simulado con Mailpit.
* Los **docentes con áreas** usan sus correos institucionales. De sus certificados solo se guardan los títulos; no se guarda ningún número de cédula.
