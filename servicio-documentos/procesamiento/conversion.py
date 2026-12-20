# Convierte Word o LaTeX a una lista de bloques (párrafos, figuras y tablas) y genera el PDF
# El PDF de Word lo genera LibreOffice, que respeta tablas, cuadros de texto, numeración y estilos;
# si no está instalado se usa una maqueta propia con ReportLab. LaTeX todavía usa esa maqueta
import hashlib
import io
import os
import re
import shutil
import subprocess
import tempfile
import unicodedata
import zipfile
from xml.sax.saxutils import escape

from docx import Document
from docx.table import Table
from docx.text.paragraph import Paragraph as ParrafoWord
from PIL import Image
from pypdf import PdfReader, PdfWriter
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.pdfgen import canvas
from reportlab.platypus import Image as ImagenPdf
from reportlab.platypus import KeepTogether, Paragraph, SimpleDocTemplate, Spacer
from reportlab.platypus import Table as TablaPdf
from reportlab.platypus import TableStyle

SECCIONES_OBLIGATORIAS = os.getenv(
    "SECCIONES_OBLIGATORIAS", "resumen,abstract,introduccion,metodologia,resultados,conclusiones,referencias"
).split(",")


# Las imágenes se vuelven a codificar como PNG: así no pasa contenido oculto ni imágenes gigantes
LADO_MAXIMO = 1600
PIXELES_MAXIMOS = 40_000_000
MAX_FIGURAS = 300
ANCHO_UTIL = A4[0] - 5 * cm
ALTO_MAXIMO_FIGURA = 17 * cm
PUNTOS_POR_PIXEL = 0.75
EXTENSIONES_IMAGEN = (".png", ".jpg", ".jpeg", ".pdf", ".eps", ".svg")
# Pie de figura o tabla: "Figura 1", "Fig. 2", "Tabla 3", "Ilustración 4", "Gráfico 5"
PIE = re.compile(r"^\s*(figura|fig\.|ilustraci[oó]n|gr[aá]fico|tabla)\s*\d+", re.IGNORECASE)
ESTILOS_PIE = ("caption", "descripción", "descripcion", "epígrafe", "epigrafe")


SOFFICE = shutil.which("soffice") or shutil.which("libreoffice")
LIMITE_LIBREOFFICE = 90
# Partes de Word que se ignoran: la copia de compatibilidad de un dibujo repite lo mismo que su versión moderna
FUERA_DE_COPIA = "[not(ancestor::*[local-name()='Fallback'])]"


class ErrorCompilacion(Exception):
    def __init__(self, errores):
        super().__init__("Errores de compilación")
        self.errores = errores


def normalizar(texto):
    sin_tildes = unicodedata.normalize("NFD", texto).encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", sin_tildes).strip().lower()


def normalizar_imagen(datos: bytes):
    """Devuelve la imagen como PNG reducido, o None si el formato no se puede mostrar (EMF, WMF, dañada)"""
    try:
        with Image.open(io.BytesIO(datos)) as imagen:
            if imagen.width * imagen.height > PIXELES_MAXIMOS:
                return None
            imagen.load()
            limpia = imagen.convert("RGBA" if imagen.mode in ("RGBA", "LA", "P") else "RGB")
            limpia.thumbnail((LADO_MAXIMO, LADO_MAXIMO))
            salida = io.BytesIO()
            limpia.save(salida, "PNG", optimize=True)
            return salida.getvalue()
    except Exception:
        return None


def _bloque_figura(figuras, datos: bytes, origen: str):
    """Agrega la imagen a la lista de figuras y devuelve su bloque"""
    numero = len(figuras) + 1
    png = normalizar_imagen(datos) if numero <= MAX_FIGURAS else None
    figuras.append(png)
    return {"texto": f"Figura {numero}", "titulo": False, "figura": numero, "leyenda": None,
            "disponible": png is not None, "formato": os.path.splitext(origen)[1].lstrip(".").lower() or "imagen",
            "huella": hashlib.sha256(datos).hexdigest()[:12]}


def _texto_figura(bloque):
    leyenda = bloque.get("leyenda")
    if not leyenda:
        return f"Figura {bloque['figura']} (sin título)"
    # Si el pie ya trae su numeración ("Figura 3. …") se respeta tal cual
    return leyenda if PIE.match(leyenda) else f"Figura {bloque['figura']}: {leyenda}"


def _es_pie(parrafo):
    return parrafo.get("pie") or bool(PIE.match(parrafo["texto"]))


def _asignar_leyendas(bloques):
    """Une cada figura con su pie, que en APA va arriba y en Word suele ir abajo"""
    for i, bloque in enumerate(bloques):
        if "figura" not in bloque:
            continue
        for vecino in (bloques[i - 1] if i > 0 else None, bloques[i + 1] if i + 1 < len(bloques) else None):
            if vecino and "figura" not in vecino and "tabla" not in vecino and not vecino["titulo"] and _es_pie(vecino):
                bloque["leyenda"] = vecino["texto"]
                # Se conserva como bloque para no mover las anclas, pero se muestra junto a la figura
                vecino["pie"] = vecino["de_figura"] = True
                break
        bloque["texto"] = _texto_figura(bloque)
    return bloques


def _bloque_tabla(filas, anchos=None):
    filas = [f for f in filas if any(c.strip() for c in f)]
    if not filas:
        return None
    bloque = {"texto": " | ".join(" · ".join(c for c in f if c) for f in filas)[:2000], "titulo": False, "tabla": filas}
    if anchos:
        bloque["anchos"] = anchos
    return bloque


def _anchos(tabla: Table):
    """Proporción de cada columna según la cuadrícula de Word, para no repartir el ancho por igual"""
    try:
        anchos = [int(c.get("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}w") or 0)
                  for c in tabla._tbl.tblGrid.iterchildren() if c.tag.endswith("}gridCol")]
    except Exception:
        return None
    total = sum(anchos)
    return [round(a / total, 4) for a in anchos] if total and all(anchos) else None


def _celdas(tabla: Table):
    filas = []
    for fila in tabla.rows:
        celdas, anterior = [], None
        for celda in fila.cells:
            # Las celdas combinadas se repiten en python-docx; se toman una sola vez
            if celda._tc is not anterior:
                celdas.append(re.sub(r"\s+", " ", celda.text).strip())
            anterior = celda._tc
        filas.append(celdas)
    return filas


def parrafos_word(contenido: bytes, figuras=None):
    """Recorre el documento en orden: párrafos, imágenes y tablas"""
    figuras = [] if figuras is None else figuras
    documento = Document(io.BytesIO(contenido))
    partes = documento.part.related_parts
    bloques = []
    for elemento in documento.element.body.iterchildren():
        etiqueta = elemento.tag.rsplit("}", 1)[-1]
        if etiqueta == "tbl":
            tabla = Table(elemento, documento)
            bloque = _bloque_tabla(_celdas(tabla), _anchos(tabla))
            if bloque:
                bloques.append(bloque)
            continue
        if etiqueta != "p":
            continue
        parrafo = ParrafoWord(elemento, documento)
        texto = parrafo.text.strip()
        estilo = (parrafo.style.name or "").lower() if parrafo.style is not None else ""
        if texto:
            bloques.append({"texto": texto, "titulo": estilo.startswith(("heading", "título", "titulo")),
                            **({"pie": True} if estilo.startswith(ESTILOS_PIE) else {})})
        # Tablas dentro de cuadros de texto, comunes en documentos convertidos desde PDF
        for interna in elemento.xpath(f".//*[local-name()='txbxContent']{FUERA_DE_COPIA}//*[local-name()='tbl']"):
            tabla = Table(interna, documento)
            bloque = _bloque_tabla(_celdas(tabla), _anchos(tabla))
            if bloque:
                bloques.append(bloque)
        # Imágenes del párrafo: a:blip en dibujos modernos y v:imagedata en los antiguos
        ids = elemento.xpath(f".//*[local-name()='blip']{FUERA_DE_COPIA}/@*[local-name()='embed']"
                             f" | .//*[local-name()='imagedata']{FUERA_DE_COPIA}/@*[local-name()='id']")
        for rid in ids:
            parte = partes.get(rid)
            if parte is not None and getattr(parte, "content_type", "").startswith("image/"):
                bloques.append(_bloque_figura(figuras, parte.blob, str(parte.partname)))
    return _asignar_leyendas(bloques)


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
    texto = re.sub(r"\\hline|\\(toprule|midrule|bottomrule)", "", texto)
    texto = re.sub(r"\\[a-zA-Z]+\*?(\[[^\]]*\])?", "", texto)
    return re.sub(r"[{}]", "", texto).strip()


FIGURA_LATEX = re.compile(r"\\begin\{(figure|table)\*?\}.*?\\end\{\1\*?\}|\\includegraphics(\[[^\]]*\])?\{[^}]+\}|\\begin\{tabular\}.*?\\end\{tabular\}", re.DOTALL)


def _imagen_latex(zip_archivo, nombres, carpeta, ruta):
    base = os.path.normpath(os.path.join(carpeta, ruta)).replace("\\", "/")
    for candidato in (base, *(base + e for e in EXTENSIONES_IMAGEN)):
        if candidato in nombres:
            return candidato, zip_archivo.read(candidato)
    return ruta, None


def _tabla_latex(fragmento):
    cuerpo = re.search(r"\\begin\{tabular\}(\{[^}]*\})?(.*?)\\end\{tabular\}", fragmento, re.DOTALL)
    if not cuerpo:
        return None
    filas = [[_limpiar_latex(c).strip() for c in fila.split("&")] for fila in re.split(r"\\\\", cuerpo.group(2))]
    return _bloque_tabla(filas)


def _bloques_entorno(fragmento, zip_archivo, nombres, carpeta, figuras):
    """Convierte un entorno figure o table, o un includegraphics suelto, en bloques"""
    leyenda = re.search(r"\\caption(\[[^\]]*\])?\{([^}]*)\}", fragmento)
    leyenda = _limpiar_latex(leyenda.group(2)) if leyenda else None
    bloques = []
    for ruta in re.findall(r"\\includegraphics(?:\[[^\]]*\])?\{([^}]+)\}", fragmento):
        origen, datos = _imagen_latex(zip_archivo, nombres, carpeta, ruta.strip())
        bloque = _bloque_figura(figuras, datos or b"", origen)
        if datos is None:
            bloque["disponible"] = False
        bloque["leyenda"] = leyenda
        bloque["texto"] = _texto_figura(bloque)
        bloques.append(bloque)
    tabla = _tabla_latex(fragmento)
    if tabla:
        if leyenda and not bloques:
            bloques.append({"texto": leyenda, "titulo": False, "pie": True})
        bloques.append(tabla)
    return bloques


def parrafos_latex(contenido: bytes, figuras=None):
    figuras = [] if figuras is None else figuras
    with zipfile.ZipFile(io.BytesIO(contenido)) as zip_archivo:
        nombres = set(zip_archivo.namelist())
        archivos = {n: zip_archivo.read(n).decode("utf-8", "ignore") for n in nombres if n.endswith(".tex")}
        principal = next(n for n, t in archivos.items() if "\\documentclass" in t)
        texto = archivos[principal]
        carpeta = os.path.dirname(principal)

        # Inserta los archivos llamados con input o include que esten dentro del proyecto
        def incluir(coincidencia):
            nombre = coincidencia.group(2)
            nombre = nombre if nombre.endswith(".tex") else nombre + ".tex"
            ruta = os.path.normpath(os.path.join(carpeta, nombre)).replace("\\", "/")
            return archivos.get(ruta, "")
        texto = re.sub(r"\\(input|include)\{([^}]+)\}", incluir, texto)

        errores = _revisar_latex(principal, texto)
        if errores:
            raise ErrorCompilacion(errores)

        cuerpo = texto.split("\\begin{document}", 1)[1].split("\\end{document}", 1)[0]
        cuerpo = re.sub(r"(?<!\\)%.*", "", cuerpo)
        # Cada figura o tabla queda en su propio bloque para conservar su lugar en el texto
        entornos = []

        def apartar(coincidencia):
            entornos.append(coincidencia.group(0))
            return f"\n\n@@ENTORNO{len(entornos) - 1}@@\n\n"
        cuerpo = FIGURA_LATEX.sub(apartar, cuerpo)

        parrafos = []
        for bloque in re.split(r"\n\s*\n", cuerpo):
            marca = re.fullmatch(r"\s*@@ENTORNO(\d+)@@\s*", bloque)
            if marca:
                parrafos.extend(_bloques_entorno(entornos[int(marca.group(1))], zip_archivo, nombres, carpeta, figuras))
                continue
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


def _flujo_figura(bloque, png, estilos):
    leyenda = Paragraph(escape(bloque["texto"]), estilos["Italic"])
    if png is None:
        aviso = f"[Figura {bloque['figura']}: formato {bloque.get('formato', '')} no se puede mostrar, revise el archivo original]"
        return [Paragraph(escape(aviso), estilos["Italic"]), Spacer(1, 6)]
    with Image.open(io.BytesIO(png)) as imagen:
        ancho, alto = imagen.size
    # Se reduce para caber en la página, pero no se agranda más allá de su tamaño a 96 ppp
    escala = min(ANCHO_UTIL / ancho, ALTO_MAXIMO_FIGURA / alto, PUNTOS_POR_PIXEL)
    return [KeepTogether([ImagenPdf(io.BytesIO(png), width=ancho * escala, height=alto * escala), Spacer(1, 4), leyenda]), Spacer(1, 8)]


def _flujo_tabla(bloque, estilos):
    columnas = max(len(f) for f in bloque["tabla"])
    filas = [[Paragraph(escape(c), estilos["BodyText"]) for c in f + [""] * (columnas - len(f))] for f in bloque["tabla"]]
    anchos = bloque.get("anchos")
    anchos = [ANCHO_UTIL * a for a in anchos] if anchos and len(anchos) == columnas else [ANCHO_UTIL / columnas] * columnas
    tabla = TablaPdf(filas, colWidths=anchos, repeatRows=1)
    tabla.setStyle(TableStyle([
        ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#eef3fb")),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]))
    return [tabla, Spacer(1, 8)]


def generar_pdf(parrafos, numero_version, huella, figuras=()):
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
        if "figura" in parrafo:
            historia += _flujo_figura(parrafo, figuras[parrafo["figura"] - 1] if parrafo["figura"] <= len(figuras) else None, estilos)
        elif "tabla" in parrafo:
            historia += _flujo_tabla(parrafo, estilos)
        elif parrafo.get("de_figura"):
            continue  # el pie ya se imprime junto a su figura
        else:
            estilo = estilos["Heading2"] if parrafo["titulo"] else estilos["Italic"] if parrafo.get("pie") else estilos["BodyText"]
            historia += [Paragraph(escape(parrafo["texto"]), estilo), Spacer(1, 4)]
    if not historia:
        historia.append(Paragraph("Documento sin texto", estilos["BodyText"]))
    documento.build(historia, onFirstPage=pie, onLaterPages=pie)
    return salida.getvalue(), paginas["total"]


def pdf_libreoffice(contenido: bytes):
    """Convierte el Word tal como se ve en Word; devuelve None si LibreOffice no está o no pudo convertirlo"""
    if not SOFFICE:
        return None
    with tempfile.TemporaryDirectory() as carpeta:
        entrada = os.path.join(carpeta, "documento.docx")
        with open(entrada, "wb") as archivo:
            archivo.write(contenido)
        orden = [SOFFICE, "--headless", "--norestore", "--nolockcheck", "--nodefault",
                 f"-env:UserInstallation=file://{carpeta}/perfil", "--convert-to", "pdf", "--outdir", carpeta, entrada]
        try:
            # Perfil propio en la carpeta temporal: no comparte configuración ni deja rastros entre documentos
            subprocess.run(orden, timeout=LIMITE_LIBREOFFICE, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                           env={"PATH": os.environ.get("PATH", ""), "HOME": carpeta, "LANG": "es_EC.UTF-8"})
        except (subprocess.SubprocessError, OSError):
            return None
        salida = os.path.join(carpeta, "documento.pdf")
        if not os.path.exists(salida):
            return None
        with open(salida, "rb") as archivo:
            return archivo.read()


def sellar(pdf: bytes, numero_version, huella):
    """Agrega al pie de cada página la versión, la huella y el número de página; devuelve el PDF y sus páginas"""
    # Las páginas se copian primero al escritor: pypdf 7 solo permite mezclar páginas que ya le pertenecen
    escritor = PdfWriter(clone_from=io.BytesIO(pdf))
    total = len(escritor.pages)
    for numero, pagina in enumerate(escritor.pages, start=1):
        ancho, alto = float(pagina.mediabox.width), float(pagina.mediabox.height)
        capa = io.BytesIO()
        lienzo = canvas.Canvas(capa, pagesize=(ancho, alto))
        lienzo.setFont("Helvetica", 7)
        lienzo.setFillColor(colors.grey)
        lienzo.drawString(1.5 * cm, 0.6 * cm, f"Versión {numero_version}   Huella {huella[:16]}")
        lienzo.drawRightString(ancho - 1.5 * cm, 0.6 * cm, f"Página {numero} de {total}")
        lienzo.save()
        pagina.merge_page(PdfReader(capa).pages[0])
    salida = io.BytesIO()
    escritor.write(salida)
    return salida.getvalue(), total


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
    figuras = [p for p in parrafos if "figura" in p]
    sin_titulo = [str(p["figura"]) for p in figuras if not p.get("leyenda")]
    if sin_titulo:
        observaciones.append("Figuras sin título ni numeración (APA 7): " + ", ".join(sin_titulo))
    no_visibles = [str(p["figura"]) for p in figuras if not p.get("disponible")]
    if no_visibles:
        observaciones.append("Figuras en un formato que no se puede mostrar o no encontradas: " + ", ".join(no_visibles))
    return {"cumple": not observaciones, "observaciones": observaciones, "secciones_faltantes": faltantes,
            "figuras": len(figuras), "tablas": sum(1 for p in parrafos if "tabla" in p)}


def procesar(formato, contenido, numero_version, huella, minimo, maximo):
    figuras = []
    parrafos = parrafos_word(contenido, figuras) if formato == "word" else parrafos_latex(contenido, figuras)
    original = pdf_libreoffice(contenido) if formato == "word" else None
    if original is not None:
        pdf, paginas = sellar(original, numero_version, huella)
    else:
        pdf, paginas = generar_pdf(parrafos, numero_version, huella, figuras)
    return {"parrafos": parrafos, "pdf": pdf, "paginas": paginas, "figuras": figuras,
            "prerevision": prerevision(parrafos, paginas, minimo, maximo)}
