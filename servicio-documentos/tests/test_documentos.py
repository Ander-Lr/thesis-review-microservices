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
