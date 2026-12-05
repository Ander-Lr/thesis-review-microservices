import time


class ServicioNoDisponible(Exception):
    pass


# Circuit Breaker basico
# Tras varios fallos seguidos deja de llamar al servicio por un tiempo y responde de inmediato
class CircuitBreaker:
    def __init__(self, nombre, max_fallos=3, espera_segundos=15):
        self.nombre = nombre
        self.max_fallos = max_fallos
        self.espera = espera_segundos
        self.fallos = 0
        self.abierto_hasta = 0

    def ejecutar(self, accion, reintentos=1):
        if time.time() < self.abierto_hasta:
            raise ServicioNoDisponible(f"El servicio de {self.nombre} no está disponible")
        for _ in range(reintentos + 1):
            try:
                resultado = accion()
                self.fallos = 0
                return resultado
            except ServicioNoDisponible:
                raise
            except Exception:
                self.fallos += 1
                if self.fallos >= self.max_fallos:
                    self.abierto_hasta = time.time() + self.espera
                    self.fallos = 0
                    break
        raise ServicioNoDisponible(f"El servicio de {self.nombre} no está disponible")
