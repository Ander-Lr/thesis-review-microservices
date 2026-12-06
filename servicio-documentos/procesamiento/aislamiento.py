# Ejecuta la conversion en un proceso hijo con limites de tiempo y memoria
# Si el documento intenta consumir demasiados recursos el proceso se corta
import multiprocessing
import resource

from procesamiento import conversion

LIMITE_SEGUNDOS = 120
LIMITE_MEMORIA = 1024 * 1024 * 1024


def _hijo(cola, formato, contenido, numero, huella, minimo, maximo):
    resource.setrlimit(resource.RLIMIT_CPU, (LIMITE_SEGUNDOS, LIMITE_SEGUNDOS))
    resource.setrlimit(resource.RLIMIT_AS, (LIMITE_MEMORIA, LIMITE_MEMORIA))
    try:
        cola.put(("ok", conversion.procesar(formato, contenido, numero, huella, minimo, maximo)))
    except conversion.ErrorCompilacion as error:
        cola.put(("error", error.errores))
    except Exception as error:
        cola.put(("error", [f"No se pudo procesar el documento {type(error).__name__}"]))


def procesar_aislado(formato, contenido, numero, huella, minimo, maximo):
    contexto = multiprocessing.get_context("fork")
    cola = contexto.Queue()
    proceso = contexto.Process(target=_hijo, args=(cola, formato, contenido, numero, huella, minimo, maximo))
    proceso.start()
    try:
        return cola.get(timeout=LIMITE_SEGUNDOS)
    except Exception:
        return ("error", [f"El procesamiento superó los {LIMITE_SEGUNDOS} segundos"])
    finally:
        proceso.join(timeout=1)
        if proceso.is_alive():
            proceso.kill()
