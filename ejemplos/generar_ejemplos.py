# Genera archivos de prueba para cargar en el sistema
# Uso   python ejemplos/generar_ejemplos.py
import io
import os
import random
import zipfile

from docx import Document

CARPETA = os.path.dirname(os.path.abspath(__file__))
SECCIONES = ["Resumen", "Abstract", "Introducción", "Marco teórico", "Metodología", "Resultados", "Conclusiones", "Referencias"]
PALABRAS = ("sistema revisión tesis estudiante tutor versión observación documento arquitectura microservicio "
            "evento seguridad datos carrera periodo calidad prueba resultado método análisis modelo proceso "
            "integración servicio usuario rendimiento disponibilidad diseño validación propuesta").split()


# Texto variado para que la compresion sea realista
def parrafo(semilla):
    azar = random.Random(semilla)
    oraciones = []
    for _ in range(6):
        oracion = " ".join(azar.choice(PALABRAS) for _ in range(azar.randint(10, 18)))
        oraciones.append(oracion.capitalize() + ".")
    return " ".join(oraciones)


def documento_word(cambios=False):
    documento = Document()
    documento.add_heading("Sistema de revisión de tesis basado en microservicios", 0)
    for seccion in SECCIONES:
        documento.add_heading(seccion, level=1)
        for i in range(45 if cambios else 30):
            texto = parrafo(f"{seccion}{i}")
            if cambios and i == 0:
                texto = "Párrafo corregido según la observación del tutor. " + texto
            documento.add_paragraph(f"{seccion} párrafo {i + 1}. {texto}")
    if cambios:
        documento.add_paragraph("Párrafo nuevo agregado en la segunda versión.")
    salida = io.BytesIO()
    documento.save(salida)
    return salida.getvalue()


def proyecto_latex(peligroso=False):
    cuerpo = "\n\n".join(f"\\section{{{s}}}\n" + "\n\n".join(parrafo(f"{s}{i}") for i in range(45)) for s in SECCIONES)
    principal = "\\documentclass{article}\n\\usepackage[utf8]{inputenc}\n\\begin{document}\n" + cuerpo + "\n\\end{document}\n"
    if peligroso:
        principal = principal.replace("\\begin{document}", "\\begin{document}\n\\immediate\\write18{cat /etc/passwd}")
    salida = io.BytesIO()
    with zipfile.ZipFile(salida, "w", zipfile.ZIP_DEFLATED) as zip_archivo:
        zip_archivo.writestr("main.tex", principal)
        zip_archivo.writestr("referencias.bib", "@article{a1, title={Ejemplo}, year={2026}}")
    return salida.getvalue()


def word_con_macro():
    entrada = zipfile.ZipFile(io.BytesIO(documento_word()))
    salida = io.BytesIO()
    with zipfile.ZipFile(salida, "w") as zip_archivo:
        for elemento in entrada.infolist():
            zip_archivo.writestr(elemento, entrada.read(elemento))
        zip_archivo.writestr("word/vbaProject.bin", b"macro")
    return salida.getvalue()


def word_con_eicar():
    documento = Document()
    documento.add_paragraph("X5O!P%@AP[4\\PZX54(P^)7CC)7}$" + "EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*")
    salida = io.BytesIO()
    documento.save(salida)
    return salida.getvalue()


ARCHIVOS = {
    "tesis_v1.docx": lambda: documento_word(),
    "tesis_v2.docx": lambda: documento_word(cambios=True),
    "tesis_latex.zip": lambda: proyecto_latex(),
    "rechazo_latex_peligroso.zip": lambda: proyecto_latex(peligroso=True),
    "rechazo_con_macro.docx": word_con_macro,
    "rechazo_eicar.docx": word_con_eicar,
}

if __name__ == "__main__":
    for nombre, generar in ARCHIVOS.items():
        with open(os.path.join(CARPETA, nombre), "wb") as archivo:
            archivo.write(generar())
        print(f"Generado {nombre}")
