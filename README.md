<div align="center">

# ThesisFlow

### Secure thesis review platform built on event-driven microservices

Students upload Word or LaTeX drafts, advisors anchor comments to the exact text,
and a choreographed Saga drives each thesis to its approved final version,
with defense in depth at every layer.

![Python](https://img.shields.io/badge/Python-FastAPI-009688?logo=fastapi&logoColor=white)
![Bun](https://img.shields.io/badge/Bun-Fastify-000000?logo=bun&logoColor=white)
![Java](https://img.shields.io/badge/Java_21-Spring_Cloud_Gateway-6DB33F?logo=spring&logoColor=white)
![React](https://img.shields.io/badge/React_19-Vite-61DAFB?logo=react&logoColor=black)
![RabbitMQ](https://img.shields.io/badge/RabbitMQ-events-FF6600?logo=rabbitmq&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-8-47A248?logo=mongodb&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

![Review screen](docs/img/revision.png)

</div>

## Highlights

* **7 microservices + API Gateway** split by Domain Driven Design bounded contexts, each one owning its database.
* **Polyglot stack** with Python FastAPI, TypeScript on Bun, Java Spring Cloud Gateway and React.
* **Event-driven** communication over RabbitMQ with the **Transactional Outbox** pattern, idempotent consumers and a dead letter queue, so no event is lost.
* **Saga by choreography** for final approval, with automatic compensations when the plagiarism score is above the career threshold.
* **Resilience** with Circuit Breaker, Retry and graceful fallbacks, both in the gateway and between services.
* **API First** with OpenAPI contracts, plus a **GraphQL** endpoint for thesis search.
* **Security by design**, detailed below.
* **Per-service CI/CD** with GitHub Actions. Each pipeline runs only when its service changes.

## Architecture

```mermaid
flowchart LR
    U[Browser] --> F[Frontend<br/>React + nginx]
    F -->|/api| G[API Gateway<br/>JWT · rate limit · circuit breaker]
    subgraph services [services network]
        G --> I[identity]
        G --> A[academic]
        G --> T[theses]
        G --> D[documents]
        G --> R[review]
        G --> N[notifications]
        G --> AU[audit]
    end
    subgraph data [data network]
        MQ[(RabbitMQ)]
        P[(PostgreSQL<br/>one DB per service)]
        M[(MongoDB)]
        W[document processor<br/>sandboxed]
    end
    T & D & R -->|events| MQ
    MQ --> T & D & R & N & AU & W
```

| Service | Stack | Storage | Responsibility |
|---|---|---|---|
| `api-gateway` | Spring Cloud Gateway | | Single entry point, JWT validation, rate limiting, correlation id, circuit breaker |
| `servicio-identidad` | FastAPI | PostgreSQL | SSO with institutional IdP adapter, 2FA, account lockout, RS256 tokens, JWKS |
| `servicio-academico` | FastAPI | PostgreSQL | Campuses, careers, periods and per-career review rules |
| `servicio-trabajos` | Bun + Fastify + GraphQL | PostgreSQL | Thesis lifecycle state machine, assignments, search |
| `servicio-documentos` | FastAPI | PostgreSQL + encrypted volume | Versioning, file validation, integrity hashes, diff between versions |
| `procesador-documentos` | Python worker | PostgreSQL | Sandboxed PDF generation and automatic pre-review |
| `servicio-revision` | Bun + Fastify | MongoDB | Anchored comments, threads, verdicts, private advisor channel |
| `servicio-notificaciones` | Bun + Fastify | PostgreSQL | In-app and email notifications with daily digest |
| `servicio-auditoria` | FastAPI | PostgreSQL | Append-only, hash-chained audit log |

### Final version Saga

```mermaid
sequenceDiagram
    participant R as review
    participant T as theses
    participant D as documents
    R->>T: verdict.issued approved
    T->>D: state changed to final_version
    alt similarity within threshold
        D->>D: mark final and lock uploads
    else similarity too high
        D-->>T: final_rejected → back to in_progress
        D-->>R: final_rejected → verdict voided
    end
```

## Security

| Threat | Control |
|---|---|
| Credential theft and brute force | Institutional SSO adapter, mandatory 2FA for staff, lockout after 5 failures, login rate limit |
| Forged or replayed tokens | RS256 JWT verified through JWKS, issuer, audience and expiry checks |
| Lateral movement | Every service re-validates the token. Three isolated Docker networks |
| Broken access control | Roles scoped per career plus per-thesis roles checked on every request |
| Malicious uploads | Whitelist and magic bytes, macro and embedded object rejection, zip bomb and path traversal checks, antivirus adapter |
| LaTeX command execution | Dangerous primitives blocked. Conversion runs in a read-only, network-isolated container with CPU, memory and process limits |
| Data at rest | Documents encrypted with Fernet. SHA-256 fingerprint per version |
| Tampering | Database triggers make versions and audit records immutable, even for superusers. Hash chain detects edits |
| XSS and injection | Parameterized queries, schema validation, HTML escaping and a strict CSP |
| Container escape | Non-root users, read-only filesystems, `cap_drop: ALL`, `no-new-privileges` |

## Screenshots

| Thesis search | Version history |
|---|---|
| ![Theses](docs/img/trabajos.png) | ![Versions](docs/img/versiones.png) |
| **Diff between versions** | **Login with 2FA** |
| ![Diff](docs/img/comparar.png) | ![Login](docs/img/login.png) |

## Getting started

Requires Docker with Compose.

```bash
git clone https://github.com/Ander-Lr/thesis-review-microservices.git
cd thesis-review-microservices
cp .env.example .env    # set passwords and generate CLAVE_CIFRADO
docker compose up -d --build
```

| URL | What |
|---|---|
| http://localhost:3090 | Web app |
| http://localhost:8080 | API Gateway |
| http://localhost:8080/docs/trabajos | Swagger UI, also `identidad`, `academico`, `documentos`, `revision`, `auditoria` |
| http://localhost:8026 | Mailpit inbox for email notifications |
| http://localhost:15673 | RabbitMQ console |

### Demo accounts

Password `Espe2026` for every account. Staff accounts (teachers, directors, library, admin) must set up two-step verification with an authenticator app (Google Authenticator, Microsoft Authenticator, Authy) the first time they sign in; after that every sign-in asks for the 6-digit code. Students can turn it on from *Mi perfil*. If someone loses their phone, the admin resets it from *Mi perfil*.

| Email | Role |
|---|---|
| atorres@espe.edu.ec | Student |
| cvcalapucha@espe.edu.ec | Student |
| cvega@espe.edu.ec | Advisor |
| rmora@espe.edu.ec | Opposing reviewer |
| dsalazar@espe.edu.ec | Career director (Software) |
| cacoronel@espe.edu.ec | Career director (Information Technology) |
| vimartinez1@espe.edu.ec | Department director (Computer Science) and teacher |
| admin@espe.edu.ec | Administrator |

### Suggested walkthrough

1. As **dsalazar**, create a thesis and assign Carla Vega as advisor and Raúl Mora as reviewer.
2. As **cvega**, move it to *En desarrollo*.
3. As **atorres**, upload `ejemplos/tesis_v1.docx`. The pre-review flags the missing pages.
4. As **cvega**, select text in the *Revisión* tab, add a major comment and request changes.
5. As **atorres**, upload `ejemplos/tesis_v2.docx`, compare both versions and mark the comment as addressed.
6. As **cvega**, verify it, register 6 % similarity and approve. The Saga marks the final version. With 15 % it compensates instead.

Try uploading `rechazo_con_macro.docx`, `rechazo_eicar.docx` or `rechazo_latex_peligroso.zip` to see the upload defenses.

## Testing

```bash
python pruebas/flujo_completo.py     # 36 end-to-end checks through the gateway
cd servicio-documentos && python -m pytest -q tests
cd servicio-trabajos && bun test     # also servicio-revision and servicio-notificaciones
cd api-gateway && ./mvnw test
```

## Documentation

The full architecture document, written in Spanish, is in [docs/arquitectura.md](docs/arquitectura.md). It covers the domain decomposition, API design, communication patterns, data consistency, security architecture, CI/CD and a cloud cost estimate.

## About

Built as the Unit 2 project for the Software Architecture course at Universidad de las Fuerzas Armadas ESPE. The identity provider, antivirus and email are simulated for the demo behind adapters that can be swapped for the real services.
