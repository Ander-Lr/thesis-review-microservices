# Validacion de archivos antes de guardarlos
# Rechaza macros, rutas peligrosas, bombas zip, ejecutables y comandos LaTeX que acceden al sistema
import io
import os
import re
import stat
import zipfile

from adaptadores.analizador_malware import es_malicioso

MAX_BYTES = 50 * 1024 * 1024
MAX_DESCOMPRIMIDO = 300 * 1024 * 1024
MAX_RELACION = 100
MAX_ENTRADAS = 2000

EXTENSIONES_LATEX = {".tex", ".bib", ".cls", ".sty", ".bst", ".bbx", ".cbx", ".png", ".jpg", ".jpeg", ".pdf", ".eps", ".svg", ".txt", ".csv"}
EXTENSIONES_TEXTO_LATEX = {".tex", ".cls", ".sty", ".bib", ".bst", ".bbx", ".cbx"}

# Primitivas que permiten ejecutar comandos o leer archivos fuera del proyecto
PRIMITIVAS_PELIGROSAS = [
    (r"\\write18", "ejecución de comandos"),
    (r"\\immediate\s*\\write", "escritura de archivos"),
    (r"\\openout", "escritura de archivos"),
    (r"\\openin", "lectura de archivos"),
    (r"\\directlua", "código Lua"),
    (r"\\(input|include|includegraphics|bibliography|addbibresource)\s*(\[[^\]]*\])?\s*\{\s*(/|~|[A-Za-z]:)", "rutas absolutas"),
    (r"\.\./", "rutas fuera del proyecto"),
    (r"\\usepackage\s*\{\s*shellesc", "ejecución de comandos"),
    (r"\\ShellEscape", "ejecución de comandos"),
]


class ArchivoRechazado(Exception):
    pass


def _revisar_entradas(zip_archivo: zipfile.ZipFile):
    entradas = zip_archivo.infolist()
    if len(entradas) > MAX_ENTRADAS:
        raise ArchivoRechazado("El archivo tiene demasiados elementos")
    total = 0
    for entrada in entradas:
        nombre = entrada.filename
        if nombre.startswith(("/", "\\")) or ".." in nombre.replace("\\", "/").split("/") or re.match(r"^[A-Za-z]:", nombre):
            raise ArchivoRechazado("El archivo contiene rutas no permitidas")
        if stat.S_ISLNK(entrada.external_attr >> 16):
            raise ArchivoRechazado("El archivo contiene enlaces simbólicos")
        total += entrada.file_size
        if entrada.compress_size and entrada.file_size / entrada.compress_size > MAX_RELACION:
            raise ArchivoRechazado("El archivo parece una bomba de compresión")
    if total > MAX_DESCOMPRIMIDO:
        raise ArchivoRechazado("El contenido descomprimido supera el límite")
    return entradas


def _validar_word(zip_archivo, entradas):
    nombres = {e.filename for e in entradas}
    if "word/document.xml" not in nombres:
        raise ArchivoRechazado("El archivo no es un documento Word válido")
    tipos = zip_archivo.read("[Content_Types].xml").decode("utf-8", "ignore") if "[Content_Types].xml" in nombres else ""
    if any(n.lower().endswith("vbaproject.bin") for n in nombres) or "macroEnabled" in tipos:
        raise ArchivoRechazado("Los documentos con macros no están permitidos")
    if any(n.startswith("word/embeddings/") and not n.lower().endswith((".png", ".jpg", ".jpeg", ".emf", ".wmf")) for n in nombres):
        raise ArchivoRechazado("El documento contiene objetos incrustados no permitidos")


def _validar_latex(zip_archivo, entradas):
    tiene_principal = False
    for entrada in entradas:
        if entrada.is_dir():
            continue
        extension = os.path.splitext(entrada.filename)[1].lower()
        if extension not in EXTENSIONES_LATEX:
            raise ArchivoRechazado(f"Tipo de archivo no permitido en el proyecto LaTeX {os.path.basename(entrada.filename)}")
        if extension in EXTENSIONES_TEXTO_LATEX:
            texto = zip_archivo.read(entrada).decode("utf-8", "ignore")
            sin_comentarios = re.sub(r"(?<!\\)%.*", "", texto)
            for patron, motivo in PRIMITIVAS_PELIGROSAS:
                if re.search(patron, sin_comentarios):
                    raise ArchivoRechazado(f"El proyecto LaTeX usa comandos no permitidos por {motivo}")
            if extension == ".tex" and "\\documentclass" in sin_comentarios:
                tiene_principal = True
    if not tiene_principal:
        raise ArchivoRechazado("El proyecto LaTeX no tiene un archivo principal con documentclass")


def validar(nombre: str, contenido: bytes) -> str:
    """Devuelve el formato word o latex si el archivo es aceptable"""
    if len(contenido) == 0:
        raise ArchivoRechazado("El archivo está vacío")
    if len(contenido) > MAX_BYTES:
        raise ArchivoRechazado("El archivo supera los 50 MB")

    extension = os.path.splitext(nombre.lower())[1]
    if extension in (".docm", ".dotm", ".doc"):
        raise ArchivoRechazado("Los documentos con macros o en formato antiguo no están permitidos")
    if extension not in (".docx", ".zip"):
        raise ArchivoRechazado("Cargue un documento docx o un proyecto LaTeX en zip")
    if not contenido.startswith(b"PK\x03\x04"):
        raise ArchivoRechazado("El contenido no coincide con la extensión del archivo")
    if es_malicioso(contenido):
        raise ArchivoRechazado("El archivo contiene software malicioso")

    try:
        with zipfile.ZipFile(io.BytesIO(contenido)) as zip_archivo:
            entradas = _revisar_entradas(zip_archivo)
            if zip_archivo.testzip() is not None:
                raise ArchivoRechazado("El archivo comprimido está dañado")
            for entrada in entradas:
                if not entrada.is_dir() and es_malicioso(zip_archivo.read(entrada)):
                    raise ArchivoRechazado("El archivo contiene software malicioso")
            if extension == ".docx":
                _validar_word(zip_archivo, entradas)
                return "word"
            _validar_latex(zip_archivo, entradas)
            return "latex"
    except zipfile.BadZipFile:
        raise ArchivoRechazado("El archivo comprimido está dañado")
