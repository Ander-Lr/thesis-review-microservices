import importlib.util
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from procesamiento import conversion  # noqa
from procesamiento.validacion import ArchivoRechazado, validar  # noqa

# Reutiliza el generador de ejemplos de la raiz del proyecto
ruta = os.path.join(os.path.dirname(__file__), "..", "..", "ejemplos", "generar_ejemplos.py")
especificacion = importlib.util.spec_from_file_location("ejemplos", ruta)
ejemplos = importlib.util.module_from_spec(especificacion)
especificacion.loader.exec_module(ejemplos)

import io  # noqa
import zipfile  # noqa

import pytest  # noqa


def test_acepta_word_y_latex():
    assert validar("tesis.docx", ejemplos.documento_word()) == "word"
    assert validar("tesis.zip", ejemplos.proyecto_latex()) == "latex"


@pytest.mark.parametrize("nombre,contenido", [
    ("macro.docx", ejemplos.word_con_macro()),
    ("virus.docx", ejemplos.word_con_eicar()),
    ("peligroso.zip", ejemplos.proyecto_latex(peligroso=True)),
    ("tesis.docm", ejemplos.documento_word()),
    ("tesis.exe", b"MZ"),
    ("falso.docx", b"%PDF texto"),
])
def test_rechaza_archivos_peligrosos(nombre, contenido):
    with pytest.raises(ArchivoRechazado):
        validar(nombre, contenido)


def test_genera_pdf_y_prerevision():
    resultado = conversion.procesar("word", ejemplos.documento_word(), 1, "a" * 64, 60, 120)
    assert resultado["pdf"].startswith(b"%PDF")
    assert resultado["paginas"] > 0
    assert resultado["prerevision"]["secciones_faltantes"] == []


def test_latex_con_errores_informa_la_linea():
    roto = b"PK"
    import io, zipfile
    salida = io.BytesIO()
    with zipfile.ZipFile(salida, "w") as z:
        z.writestr("main.tex", "\\documentclass{article}\n\\begin{document}\n\\begin{itemize}\nHola\n\\end{document}\n")
    with pytest.raises(conversion.ErrorCompilacion) as error:
        conversion.parrafos_latex(salida.getvalue())
    assert any("itemize" in e for e in error.value.errores)


def _png(color, tamano=(400, 300)):
    from PIL import Image as Img
    salida = io.BytesIO()
    Img.new("RGB", tamano, color).save(salida, "PNG")
    return salida.getvalue()


def _word_con_figuras(color="steelblue"):
    from docx import Document
    documento = Document()
    documento.add_heading("Resultados", level=1)
    documento.add_paragraph("Texto antes de la figura.")
    documento.add_picture(io.BytesIO(_png(color)))
    documento.add_paragraph("Figura 1. Arquitectura de microservicios", style="Caption")
    tabla = documento.add_table(rows=2, cols=2)
    tabla.cell(0, 0).text, tabla.cell(0, 1).text = "Modelo", "Exactitud"
    tabla.cell(1, 0).text, tabla.cell(1, 1).text = "XGBoost", "0,97"
    documento.add_picture(io.BytesIO(_png("tomato")))  # sin pie a propósito
    salida = io.BytesIO()
    documento.save(salida)
    return salida.getvalue()


def test_word_conserva_figuras_tablas_y_su_orden():
    contenido = _word_con_figuras()
    assert validar("tesis.docx", contenido) == "word"
    resultado = conversion.procesar("word", contenido, 1, "a" * 64, 1, 100)
    bloques = resultado["parrafos"]
    tipos = ["figura" if "figura" in b else "tabla" if "tabla" in b else "texto" for b in bloques]
    assert tipos.index("figura") < tipos.index("tabla")
    figura = next(b for b in bloques if b.get("figura") == 1)
    assert figura["leyenda"] == "Figura 1. Arquitectura de microservicios" and figura["disponible"]
    assert next(b for b in bloques if "tabla" in b)["tabla"][1] == ["XGBoost", "0,97"]
    # Las imágenes llegan al PDF y se guardan aparte como PNG
    assert resultado["pdf"].count(b"/Subtype /Image") >= 2
    assert all(f.startswith(b"\x89PNG") for f in resultado["figuras"])
    pre = resultado["prerevision"]
    assert pre["figuras"] == 2 and pre["tablas"] == 1
    assert any("sin título" in o and "2" in o for o in pre["observaciones"])


def test_imagen_danada_o_gigante_no_se_muestra():
    assert conversion.normalizar_imagen(b"no es una imagen") is None
    assert conversion.normalizar_imagen(_png("white", (8000, 6000))) is None
    reducida = conversion.normalizar_imagen(_png("white", (3200, 1600)))
    from PIL import Image as Img
    assert max(Img.open(io.BytesIO(reducida)).size) == conversion.LADO_MAXIMO


def test_latex_conserva_figuras_con_su_titulo():
    salida = io.BytesIO()
    with zipfile.ZipFile(salida, "w") as z:
        z.writestr("main.tex", "\\documentclass{article}\n\\begin{document}\n\\section{Resultados}\nTexto.\n\n"
                   "\\begin{figure}\n\\centering\n\n\\includegraphics[width=0.8\\textwidth]{img/red}\n"
                   "\\caption{Topología de la red IoT}\n\\end{figure}\n\n\\includegraphics{falta.png}\n\n"
                   "\\begin{tabular}{ll}\nA & B \\\\\n\\hline\n1 & 2 \\\\\n\\end{tabular}\n\\end{document}\n")
        z.writestr("img/red.png", _png("green"))
    resultado = conversion.procesar("latex", salida.getvalue(), 1, "b" * 64, 1, 100)
    figuras = [b for b in resultado["parrafos"] if "figura" in b]
    assert figuras[0]["leyenda"] == "Topología de la red IoT" and figuras[0]["disponible"]
    assert figuras[1]["disponible"] is False and resultado["figuras"][1] is None
    assert next(b for b in resultado["parrafos"] if "tabla" in b)["tabla"][:2] == [["A", "B"], ["1", "2"]]


def test_comparar_detecta_cambio_de_imagen():
    from controllers import version_controller as ctrl

    class V:
        numero = 1

        def __init__(self, contenido):
            self.texto = __import__("json").dumps(conversion.procesar("word", contenido, 1, "c" * 64, 1, 100)["parrafos"])

    cambios = ctrl.comparar(V(_word_con_figuras("steelblue")), V(_word_con_figuras("gold")))["cambios"]
    assert any(c["tipo"] != "igual" and "Figura 1" in (c.get("texto") or str(c.get("partes"))) for c in cambios)


def _docx_con_cuadro_de_texto():
    """Word como los que salen de convertir un PDF: una tabla dentro de un cuadro de texto, con su copia antigua"""
    from docx import Document
    from docx.oxml import parse_xml

    documento = Document()
    documento.add_paragraph("Texto antes de la tabla")
    tabla = documento.add_table(rows=2, cols=2)
    tabla.cell(0, 0).text, tabla.cell(0, 1).text = "Partición", "Flujos"
    tabla.cell(1, 0).text, tabla.cell(1, 1).text = "Entrenamiento", "137 526"
    xml_tabla = tabla._tbl.xml
    tabla._tbl.getparent().remove(tabla._tbl)
    cuadro = (
        '<w:r xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
        ' xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">'
        '<mc:AlternateContent><mc:Choice Requires="wps"><w:drawing><w:txbxContent>' + xml_tabla +
        '</w:txbxContent></w:drawing></mc:Choice><mc:Fallback><w:pict><w:txbxContent>' + xml_tabla +
        '</w:txbxContent></w:pict></mc:Fallback></mc:AlternateContent></w:r>')
    documento.add_paragraph("Tabla 11. Partición")._p.append(parse_xml(cuadro))
    salida = io.BytesIO()
    documento.save(salida)
    return salida.getvalue()


def test_lee_una_sola_vez_las_tablas_de_los_cuadros_de_texto():
    tablas = [b for b in conversion.parrafos_word(_docx_con_cuadro_de_texto()) if "tabla" in b]
    assert len(tablas) == 1
    assert tablas[0]["tabla"] == [["Partición", "Flujos"], ["Entrenamiento", "137 526"]]
    assert tablas[0]["anchos"] and abs(sum(tablas[0]["anchos"]) - 1) < 0.01


def test_sella_cada_pagina_con_version_huella_y_numero():
    from pypdf import PdfReader

    pdf, _ = conversion.generar_pdf([{"texto": "Hola", "titulo": False}], 1, "b" * 64)
    sellado, paginas = conversion.sellar(pdf, 3, "c" * 64)
    texto = PdfReader(io.BytesIO(sellado)).pages[0].extract_text()
    assert paginas == 1 and "Versión 3" in texto and "Página 1 de 1" in texto


@pytest.mark.skipif(conversion.SOFFICE is None, reason="LibreOffice no está instalado")
def test_word_se_convierte_con_libreoffice_y_conserva_las_tablas():
    from pypdf import PdfReader

    from docx import Document

    documento = Document()
    tabla = documento.add_table(rows=2, cols=2)
    tabla.cell(0, 0).text, tabla.cell(1, 1).text = "Partición", "137 526"
    salida = io.BytesIO()
    documento.save(salida)
    resultado = conversion.procesar("word", salida.getvalue(), 1, "a" * 64, 1, 120)
    texto = PdfReader(io.BytesIO(resultado["pdf"])).pages[0].extract_text()
    assert "137 526" in texto and "Huella" in texto
