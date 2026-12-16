import { useState } from 'react';
import { GUIAS } from '../api/guia';
import { ROLES } from '../api/textos';

const CLAVE = 'guia_oculta';

function leerOculta() {
  try { return localStorage.getItem(CLAVE) === '1'; } catch { return false; }
}

// Explica qué puede hacer el usuario según los roles con los que ingresó
export function GuiaRol({ roles }: { roles: string[] }) {
  const [oculta, setOculta] = useState(leerOculta);
  const guias = roles.filter((r) => GUIAS[r]);
  if (guias.length === 0) return null;

  const alternar = () => {
    setOculta(!oculta);
    try { localStorage.setItem(CLAVE, oculta ? '0' : '1'); } catch { /* el navegador no guarda preferencias */ }
  };

  return (
    <div className="card guia-rol">
      <div className="card-header d-flex align-items-center justify-content-between gap-2">
        <div className="d-flex align-items-center gap-2">
          <span className="avtar avtar-s bg-light-primary"><i className="ph ph-lightbulb" /></span>
          <div>
            <h5 className="mb-0">¿Qué puedo hacer aquí?</h5>
            <small className="text-muted">Guía para {guias.map((r) => ROLES[r] ?? r).join(' y ')}</small>
          </div>
        </div>
        <button className="btn btn-light-secondary btn-sm" onClick={alternar} aria-expanded={!oculta}>
          {oculta ? 'Mostrar guía' : 'Ocultar guía'}
        </button>
      </div>
      {!oculta && (
        <div className="card-body">
          <div className="row g-4">
            {guias.map((rol) => (
              <div key={rol} className={guias.length > 1 ? 'col-lg-6' : 'col-12'}>
                <h6 className="d-flex align-items-center gap-2"><i className={`ph ${GUIAS[rol]!.icono} text-primary f-20`} />{GUIAS[rol]!.titulo}</h6>
                <ol className="guia-pasos">
                  {GUIAS[rol]!.pasos.map((paso) => <li key={paso}>{paso}</li>)}
                </ol>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
