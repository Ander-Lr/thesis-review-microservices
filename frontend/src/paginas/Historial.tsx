import { useEffect, useState } from 'react';
import { http } from '../api/http';
import { ESTADOS, fecha, ROLES } from '../api/textos';
import type { Asignacion, Trabajo } from '../api/tipos';
import { Vacio } from '../componentes/Vacio';

type Transicion = { id: number; desde: string; hacia: string; usuario_nombre: string | null; motivo: string | null; fecha: string };

export function Historial({ trabajo }: { trabajo: Trabajo }) {
  const [transiciones, setTransiciones] = useState<Transicion[]>([]);
  const [asignaciones, setAsignaciones] = useState<Asignacion[]>([]);

  useEffect(() => {
    http.get<Transicion[]>(`/trabajos/${trabajo.id}/transiciones`).then(setTransiciones).catch(() => {});
    http.get<Asignacion[]>(`/trabajos/${trabajo.id}/asignaciones`).then(setAsignaciones).catch(() => {});
  }, [trabajo.id, trabajo.estado]);

  return (
    <div className="row">
      <div className="col-lg-7">
        <div className="card">
          <div className="card-header"><h5>Cambios de estado</h5></div>
          <div className="card-body">
            {transiciones.length === 0 && <Vacio icono="ph-clock-counter-clockwise" titulo="Sin cambios registrados" />}
            <ul className="linea-tiempo">
              {transiciones.map((t) => (
                <li key={t.id}>
                  <div className="d-flex flex-wrap align-items-center gap-2">
                    <span className="f-w-600">{ESTADOS[t.hacia]}</span>
                    <small className="text-muted">{fecha(t.fecha)} · {t.usuario_nombre ?? 'Sistema'}</small>
                  </div>
                  {t.motivo && <p className="text-muted small mb-0">{t.motivo}</p>}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
      <div className="col-lg-5">
        <div className="card">
          <div className="card-header"><h5>Asignaciones de docentes</h5></div>
          <div className="card-body">
            {asignaciones.length === 0 && <Vacio icono="ph-users" titulo="Sin docentes asignados" />}
            <ul className="list-unstyled mb-0 d-grid gap-3">
              {asignaciones.map((a) => (
                <li key={a.id} className="d-flex align-items-center gap-3">
                  <span className={`avtar avtar-s ${a.vigente ? 'bg-light-primary' : 'bg-light-secondary'}`}><i className="ph ph-chalkboard-teacher" /></span>
                  <div className="flex-grow-1">
                    <p className="mb-0 f-w-500">{a.docente_nombre}</p>
                    <small className="text-muted">{ROLES[a.rol]}{a.fecha && ` · ${fecha(a.fecha)}`}</small>
                  </div>
                  <span className={`badge ${a.vigente ? 'bg-light-success' : 'bg-light-secondary'}`}>{a.vigente ? 'Vigente' : 'Reemplazado'}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
