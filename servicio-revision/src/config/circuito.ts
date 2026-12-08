// Circuit Breaker basico
// Tras varios fallos seguidos deja de llamar al servicio por un tiempo y responde de inmediato
export class ServicioNoDisponible extends Error {}

export class CircuitBreaker {
    private fallos = 0;
    private abiertoHasta = 0;

    constructor(private nombre: string, private maxFallos = 3, private esperaMs = 15000) {}

    get estado() {
        return Date.now() < this.abiertoHasta ? "abierto" : "cerrado";
    }

    async ejecutar<T>(accion: () => Promise<T>, reintentos = 1): Promise<T> {
        if (this.estado === "abierto") {
            throw new ServicioNoDisponible(`El servicio de ${this.nombre} no está disponible`);
        }
        for (let intento = 0; intento <= reintentos; intento++) {
            try {
                const resultado = await accion();
                this.fallos = 0;
                return resultado;
            } catch (error) {
                // Los errores de negocio no cuentan como falla del servicio
                if (!(error instanceof ServicioNoDisponible) && error instanceof Error && error.name === "ErrorNegocio") {
                    throw error;
                }
                this.fallos++;
                if (this.fallos >= this.maxFallos) {
                    this.abiertoHasta = Date.now() + this.esperaMs;
                    this.fallos = 0;
                    break;
                }
            }
        }
        throw new ServicioNoDisponible(`El servicio de ${this.nombre} no está disponible`);
    }
}

export class ErrorNegocio extends Error {
    constructor(public status: number, mensaje: string) {
        super(mensaje);
        this.name = "ErrorNegocio";
    }
}
