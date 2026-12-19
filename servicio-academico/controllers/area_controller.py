import re
import unicodedata

from sqlalchemy.orm import Session

from models.area import Area, DocenteArea, PerfilDocente, TituloDocente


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


def perfiles(db: Session, area: str | None = None):
    nombres = {a.codigo: a.nombre for a in db.query(Area)}
    consulta = db.query(PerfilDocente).order_by(PerfilDocente.nombre)
    if area:
        correos = db.query(DocenteArea.correo).filter(DocenteArea.area == area)
        consulta = consulta.filter(PerfilDocente.correo.in_(correos))
    lista = consulta.all()
    correos = [p.correo for p in lista]
    titulos = db.query(TituloDocente).filter(TituloDocente.correo.in_(correos)).all()
    relaciones = db.query(DocenteArea).filter(DocenteArea.correo.in_(correos)).order_by(DocenteArea.prioridad).all()
    return [{
        "correo": p.correo,
        "nombre": p.nombre,
        "titulos": [t for t in titulos if t.correo == p.correo],
        "areas": [{"area": r.area, "nombre": nombres.get(r.area, r.area), "prioridad": r.prioridad}
                  for r in relaciones if r.correo == p.correo],
    } for p in lista]


def reemplazar_areas(db: Session, correo: str, areas):
    db.query(DocenteArea).filter(DocenteArea.correo == correo).delete()
    for a in areas:
        db.add(DocenteArea(correo=correo, area=a.area, prioridad=a.prioridad))
    db.commit()
