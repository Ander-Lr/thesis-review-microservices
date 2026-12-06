# Convierte Word o LaTeX a una lista de parrafos y genera el PDF
# Es una conversion basica para la demostracion
# En produccion se usaria LibreOffice y una compilacion LaTeX real dentro del mismo aislamiento
import io
import os
import re
import unicodedata
import zipfile
from xml.sax.saxutils import escape

from docx import Document
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer

SECCIONES_OBLIGATORIAS = os.getenv(
    "SECCIONES_OBLIGATORIAS", "resumen,abstract,introduccion,metodologia,resultados,conclusiones,referencias"
).split(",")


class ErrorCompilacion(Exception):
    def __init__(self, errores):
        super().__init__("Errores de compilación")
        self.errores = errores


def normalizar(texto):
    sin_tildes = unicodedata.normalize("NFD", texto).encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", sin_tildes).strip().lower()


def parrafos_word(contenido: bytes):
    documento = Document(io.BytesIO(contenido))
    parrafos = []
    for p in documento.paragraphs:
        texto = p.text.strip()
        if texto:
            estilo = (p.style.name or "").lower() if p.style is not None else ""
            parrafos.append({"texto": texto, "titulo": estilo.startswith(("heading", "título", "titulo"))})
    return parrafos


def _revisar_latex(nombre, texto):
    errores = []
    if "\\begin{document}" not in texto:
        errores.append(f"{nombre} no tiene begin document")
    if "\\end{document}" not in texto:
        errores.append(f"{nombre} no tiene end document")
    pila = []
    for numero, linea in enumerate(texto.splitlines(), start=1):
        linea = re.sub(r"(?<!\\)%.*", "", linea)
        for tipo, entorno in re.findall(r"\\(begin|end)\{([^}]+)\}", linea):
            if tipo == "begin":
                pila.append((entorno, numero))
            elif not pila or pila[-1][0] != entorno:
                errores.append(f"Línea {numero} cierra {entorno} sin haberlo abierto")
            else:
                pila.pop()
    for entorno, numero in pila:
        errores.append(f"Línea {numero} abre {entorno} y nunca lo cierra")
    if texto.count("{") != texto.count("}"):
        errores.append(f"{nombre} tiene llaves sin cerrar")
    return errores


def _limpiar_latex(texto):
    texto = re.sub(r"(?<!\\)%.*", "", texto)
    texto = re.sub(r"\\(textbf|textit|emph|underline|texttt)\{([^}]*)\}", r"\2", texto)
    texto = re.sub(r"\\(cite|ref|label|includegraphics|caption)(\[[^\]]*\])?\{[^}]*\}", "", texto)
    texto = re.sub(r"\\[a-zA-Z]+\*?(\[[^\]]*\])?", "", texto)
    return re.sub(r"[{}]", "", texto).strip()


def parrafos_latex(contenido: bytes):
    with zipfile.ZipFile(io.BytesIO(contenido)) as zip_archivo:
        archivos = {n: zip_archivo.read(n).decode("utf-8", "ignore") for n in zip_archivo.namelist() if n.endswith(".tex")}
    principal = next(n for n, t in archivos.items() if "\\documentclass" in t)
    texto = archivos[principal]

    # Inserta los archivos llamados con input o include que esten dentro del proyecto
    def incluir(coincidencia):
        nombre = coincidencia.group(2)
        nombre = nombre if nombre.endswith(".tex") else nombre + ".tex"
        ruta = os.path.normpath(os.path.join(os.path.dirname(principal), nombre)).replace("\\", "/")
        return archivos.get(ruta, "")
    texto = re.sub(r"\\(input|include)\{([^}]+)\}", incluir, texto)

    errores = _revisar_latex(principal, texto)
    if errores:
        raise ErrorCompilacion(errores)

    cuerpo = texto.split("\\begin{document}", 1)[1].split("\\end{document}", 1)[0]
    parrafos = []
    for bloque in re.split(r"\n\s*\n", cuerpo):
        titulo = re.search(r"\\(chapter|section|subsection)\*?\{([^}]*)\}", bloque)
        if titulo:
            parrafos.append({"texto": titulo.group(2).strip(), "titulo": True})
            bloque = bloque.replace(titulo.group(0), "")
        if re.search(r"\\begin\{abstract\}", bloque):
            parrafos.append({"texto": "Resumen", "titulo": True})
        limpio = _limpiar_latex(bloque)
        if limpio:
            parrafos.append({"texto": re.sub(r"\s+", " ", limpio), "titulo": False})
    return parrafos


def generar_pdf(parrafos, numero_version, huella):
    """Devuelve el PDF en bytes y su numero de paginas"""
    estilos = getSampleStyleSheet()
    salida = io.BytesIO()
    paginas = {"total": 0}

    def pie(canvas, documento):
        paginas["total"] += 1
        canvas.setFont("Helvetica", 8)
        canvas.drawString(2 * cm, 1.2 * cm, f"Versión {numero_version}   Huella {huella[:16]}")
        canvas.drawRightString(A4[0] - 2 * cm, 1.2 * cm, f"Página {documento.page}")

    documento = SimpleDocTemplate(salida, pagesize=A4, leftMargin=2.5 * cm, rightMargin=2.5 * cm, topMargin=2.5 * cm, bottomMargin=2.5 * cm)
    historia = []
    for parrafo in parrafos:
        estilo = estilos["Heading2"] if parrafo["titulo"] else estilos["BodyText"]
        historia.append(Paragraph(escape(parrafo["texto"]), estilo))
        historia.append(Spacer(1, 4))
    if not historia:
        historia.append(Paragraph("Documento sin texto", estilos["BodyText"]))
    documento.build(historia, onFirstPage=pie, onLaterPages=pie)
    return salida.getvalue(), paginas["total"]


def prerevision(parrafos, paginas, minimo, maximo):
    """Revisa la extension y las secciones obligatorias de la Guia metodologica"""
    titulos = " | ".join(normalizar(p["texto"]) for p in parrafos if p["titulo"])
    faltantes = [s for s in SECCIONES_OBLIGATORIAS if s not in titulos]
    observaciones = []
    if paginas < minimo:
        observaciones.append(f"Tiene {paginas} páginas y el mínimo es {minimo}")
    if paginas > maximo:
        observaciones.append(f"Tiene {paginas} páginas y el máximo es {maximo}")
    if faltantes:
        observaciones.append("Faltan secciones " + ", ".join(faltantes))
    return {"cumple": not observaciones, "observaciones": observaciones, "secciones_faltantes": faltantes}


def procesar(formato, contenido, numero_version, huella, minimo, maximo):
    parrafos = parrafos_word(contenido) if formato == "word" else parrafos_latex(contenido)
    pdf, paginas = generar_pdf(parrafos, numero_version, huella)
    return {"parrafos": parrafos, "pdf": pdf, "paginas": paginas, "prerevision": prerevision(parrafos, paginas, minimo, maximo)}
