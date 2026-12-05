import os

from cryptography.fernet import Fernet

# Los archivos se guardan cifrados en disco con una clave que solo tiene este servicio
_clave = os.getenv("CLAVE_CIFRADO") or Fernet.generate_key().decode()
if not os.getenv("CLAVE_CIFRADO"):
    print("Aviso CLAVE_CIFRADO no definida, se usa una clave temporal")
_fernet = Fernet(_clave.encode())

ALMACEN = os.getenv("ALMACEN", "almacen")


def guardar(ruta_relativa, contenido: bytes):
    ruta = os.path.join(ALMACEN, ruta_relativa)
    os.makedirs(os.path.dirname(ruta), exist_ok=True)
    with open(ruta, "wb") as archivo:
        archivo.write(_fernet.encrypt(contenido))


def leer(ruta_relativa) -> bytes:
    with open(os.path.join(ALMACEN, ruta_relativa), "rb") as archivo:
        return _fernet.decrypt(archivo.read())
