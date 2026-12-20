import os
import re
import unicodedata

from sqlalchemy.orm import Session

from models.area import Area, Asignatura, CargaDocente, DocenteArea, PerfilDocente, TituloDocente, TutoriaUIC

# Periodo cuyo distributivo se usa para proponer revisores, con el código de la ESPE
PERIODO_VIGENTE = os.getenv("PERIODO_VIGENTE", "202651")


def normalizar(texto: str) -> str:
    sin_tildes = unicodedata.normalize("NFD", texto).encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", sin_tildes).strip().lower()


def sugerir(areas: list[Area], titulo: str, maximo: int = 3):
    """Ordena las áreas por cuántas palabras clave aparecen en el título del tema"""
    texto = f" {re.sub(r'[^a-z0-9]+', ' ', normalizar(titulo))} "
    resultado = []
    for area in areas:
        claves = [c.strip() for c in (area.palabras_clave or "").split(",") if c.strip()]
        coincidencias = [c for c in claves if f" {normalizar(c)} " in texto]
        if coincidencias:
            resultado.append({"codigo": area.codigo, "nombre": area.nombre, "coincidencias": coincidencias})
    # Más coincidencias primero; el código desempata para que el orden sea estable
    return sorted(resultado, key=lambda s: (-len(s["coincidencias"]), s["codigo"]))[:maximo]


def carga(db: Session, periodo: str = PERIODO_VIGENTE):
    """Materias del distributivo con su área y el docente que las dicta"""
    nombres = {a.codigo: a.nombre for a in db.query(Area)}
    filas = (db.query(CargaDocente, Asignatura, PerfilDocente)
             .join(Asignatura, Asignatura.codigo == CargaDocente.asignatura)
             .join(PerfilDocente, PerfilDocente.correo == CargaDocente.correo)
             .filter(CargaDocente.periodo == periodo)
             .order_by(CargaDocente.pao, Asignatura.nombre).all())
    return [{
        "nrc": c.nrc, "codigo": a.codigo, "nombre": a.nombre, "pao": c.pao, "horas": c.horas,
        "area": a.area, "area_nombre": nombres.get(a.area) if a.area else None,
        "docente": p.nombre, "correo": p.correo,
    } for c, a, p in filas]


def perfiles(db: Session, area: str | None = None):
    nombres = {a.codigo: a.nombre for a in db.query(Area)}
    materias = carga(db)
    consulta = db.query(PerfilDocente).order_by(PerfilDocente.nombre)
    if area:
        # Cuenta tanto quien tiene títulos en el área como quien dicta materias de ella
        por_titulo = {c for (c,) in db.query(DocenteArea.correo).filter(DocenteArea.area == area)}
        por_materia = {m["correo"] for m in materias if m["area"] == area}
        consulta = consulta.filter(PerfilDocente.correo.in_(por_titulo | por_materia))
    lista = consulta.all()
    correos = [p.correo for p in lista]
    titulos = db.query(TituloDocente).filter(TituloDocente.correo.in_(correos)).all()
    relaciones = db.query(DocenteArea).filter(DocenteArea.correo.in_(correos)).order_by(DocenteArea.prioridad).all()
    tutorias = {t.correo: t.estudiantes for t in db.query(TutoriaUIC).filter(TutoriaUIC.periodo == PERIODO_VIGENTE)}
    return [{
        "correo": p.correo,
        "nombre": p.nombre,
        "titulos": [t for t in titulos if t.correo == p.correo],
        "areas": [{"area": r.area, "nombre": nombres.get(r.area, r.area), "prioridad": r.prioridad}
                  for r in relaciones if r.correo == p.correo],
        "materias": [m for m in materias if m["correo"] == p.correo],
        "horas_semanales": sum(m["horas"] or 0 for m in materias if m["correo"] == p.correo),
        "estudiantes_uic": tutorias.get(p.correo, 0),
    } for p in lista]


def reemplazar_areas(db: Session, correo: str, areas):
    db.query(DocenteArea).filter(DocenteArea.correo == correo).delete()
    for a in areas:
        db.add(DocenteArea(correo=correo, area=a.area, prioridad=a.prioridad))
    db.commit()
