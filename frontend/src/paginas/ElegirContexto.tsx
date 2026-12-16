import { useEffect, useState } from 'react';
import { http, textoDeError } from '../api/http';
import { ROLES } from '../api/textos';
import type { Carrera, Contexto } from '../api/tipos';
import { MarcoAcceso } from '../componentes/MarcoAcceso';

type Props = { contextos: Contexto[]; alElegir: (carreraId: number | null) => Promise<void>; alSalir: () => void };

export function ElegirContexto({ contextos, alElegir, alSalir }: Props) {
  const [carreras, setCarreras] = useState<Carrera[]>([]);
  const [error, setError] = useState('');
  const [eligiendo, setEligiendo] = useState<number | null | undefined>(undefined);

  useEffect(() => {
    http.get<Carrera[]>('/carreras').then(setCarreras).catch((e) => setError(textoDeError(e)));
  }, []);

  const nombre = (id: number | null) => (id === null ? 'Todas las carreras' : carreras.find((c) => c.id === id)?.nombre ?? `Carrera ${id}`);

  const elegir = async (id: number | null) => {
    setError('');
    setEligiendo(id);
    try {
      await alElegir(id);
    } catch (e) {
      setError(textoDeError(e));
      setEligiendo(undefined);
    }
  };

  return (
    <MarcoAcceso titulo="¿Dónde va a trabajar hoy?" subtitulo="Tiene roles en más de una carrera. Solo verá la información de la que elija y puede cambiarla al volver a ingresar.">
      {error && <div className="alert alert-danger py-2">{error}</div>}
      {contextos.length === 0 && <div className="alert alert-warning">No tiene roles en el periodo actual. Consulte con su director de carrera.</div>}
      <div className="d-grid gap-3">
        {contextos.map((c) => (
          <button key={String(c.carrera_id)} className="card contexto mb-0 text-start" disabled={eligiendo !== undefined} onClick={() => elegir(c.carrera_id)}>
            <div className="card-body d-flex align-items-center gap-3">
              <span className="avtar avtar-s bg-light-primary"><i className="ph ph-graduation-cap" /></span>
              <div className="flex-grow-1">
                <h6 className="mb-0">{nombre(c.carrera_id)}</h6>
                <small className="text-muted">{c.roles.map((r) => ROLES[r] ?? r).join(', ')}</small>
              </div>
              {eligiendo === c.carrera_id ? <span className="spinner-border spinner-border-sm text-primary" /> : <i className="ph ph-caret-right text-muted" />}
            </div>
          </button>
        ))}
      </div>
      <div className="text-center mt-4"><button className="btn btn-link" onClick={alSalir}>Salir</button></div>
    </MarcoAcceso>
  );
}
