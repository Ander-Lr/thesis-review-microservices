import { useEffect, useState } from 'react';
import { http } from '../api/http';
import { ESTADOS, fecha, ROLES } from '../api/textos';
import type { Asignacion, Trabajo } from '../api/tipos';

type Transicion = { id: number; desde: string; hacia: string; usuario_nombre: string | null; motivo: string | null; fecha: string };

export function Historial({ trabajo }: { trabajo: Trabajo }) {
  const [transiciones, setTransiciones] = useState<Transicion[]>([]);
  const [asignaciones, setAsignaciones] = useState<Asignacion[]>([]);

  useEffect(() => {
    http.get<Transicion[]>(`/trabajos/${trabajo.id}/transiciones`).then(setTransiciones).catch(() => {});
    http.get<Asignacion[]>(`/trabajos/${trabajo.id}/asignaciones`).then(setAsignaciones).catch(() => {});
  }, [trabajo.id, trabajo.estado]);

  return (
    <div className="pagina">
      <section className="tarjeta">
        <h2>Cambios de estado</h2>
        <ul className="linea-tiempo">
          {transiciones.map((t) => (
            <li key={t.id}>
              <strong>{ESTADOS[t.hacia]}</strong> <span className="suave">{fecha(t.fecha)} · {t.usuario_nombre ?? 'Sistema'}</span>
              {t.motivo && <div>{t.motivo}</div>}
            </li>
          ))}
        </ul>
      </section>
      <section className="tarjeta">
        <h2>Asignaciones</h2>
        <ul className="linea-tiempo">
          {asignaciones.map((a) => (
            <li key={a.id}>
              {ROLES[a.rol]} {a.docente_nombre} <span className="suave">{a.fecha && fecha(a.fecha)} · {a.vigente ? 'vigente' : 'reemplazado'}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
