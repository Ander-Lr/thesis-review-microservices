from sqlalchemy.orm import Session


def listar(db: Session, modelo, **filtros):
    consulta = db.query(modelo)
    for campo, valor in filtros.items():
        if valor is not None:
            consulta = consulta.filter(getattr(modelo, campo) == valor)
    return consulta.order_by(modelo.id).all()


def crear(db: Session, modelo, datos: dict):
    registro = modelo(**datos)
    db.add(registro)
    db.commit()
    db.refresh(registro)
    return registro


def actualizar(db: Session, registro, cambios: dict):
    for campo, valor in cambios.items():
        setattr(registro, campo, valor)
    db.commit()
    db.refresh(registro)
    return registro
