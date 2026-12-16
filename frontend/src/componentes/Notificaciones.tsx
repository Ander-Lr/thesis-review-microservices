import { useCallback, useEffect, useState } from 'react';
import { http } from '../api/http';
import { navegar } from '../api/ruta';
import { fecha } from '../api/textos';
import { useCierreExterno } from './useCierreExterno';

type Notificacion = { id: number; trabajo_id: number; mensaje: string; leida: boolean; fecha: string };

const INTERVALO_MS = 15000;

// Campana con los avisos del usuario; la preferencia de correo está en Mi perfil
export function Notificaciones() {
  const [abierto, setAbierto] = useState(false);
  const [lista, setLista] = useState<Notificacion[]>([]);
  const [noLeidas, setNoLeidas] = useState(0);
  const cerrar = useCallback(() => setAbierto(false), []);
  const caja = useCierreExterno<HTMLLIElement>(abierto, cerrar);

  const cargar = () =>
    http.get<{ no_leidas: number; notificaciones: Notificacion[] }>('/notificaciones')
      .then((r) => { setLista(r.notificaciones); setNoLeidas(r.no_leidas); })
      .catch(() => {});

  useEffect(() => {
    cargar();
    const intervalo = setInterval(cargar, INTERVALO_MS);
    return () => clearInterval(intervalo);
  }, []);

  const abrir = async (n: Notificacion) => {
    if (!n.leida) await http.patch(`/notificaciones/${n.id}/leida`, {}).catch(() => {});
    setAbierto(false);
    cargar();
    navegar(`/trabajos/${n.trabajo_id}`);
  };

  return (
    <li className={`dropdown pc-h-item ${abierto ? 'show' : ''}`} ref={caja}>
      <a href="#" role="button" className="pc-head-link dropdown-toggle arrow-none me-0" onClick={(e) => { e.preventDefault(); setAbierto(!abierto); }}
        aria-expanded={abierto} aria-label={`Avisos${noLeidas ? `, ${noLeidas} sin leer` : ''}`} title="Avisos">
        <i className="ph ph-bell" />
        {noLeidas > 0 && <span className="badge bg-danger pc-h-badge">{noLeidas > 9 ? '9+' : noLeidas}</span>}
      </a>
      {abierto && (
        <div className="dropdown-menu dropdown-notification dropdown-menu-end pc-h-dropdown show">
          <div className="dropdown-header d-flex align-items-center justify-content-between">
            <h5 className="m-0">Avisos</h5>
            {noLeidas > 0 && <span className="badge bg-light-primary">{noLeidas} sin leer</span>}
          </div>
          <div className="dropdown-body px-3 pb-3">
            {lista.length === 0 && (
              <div className="text-center text-muted py-3">
                <i className="ph ph-bell-slash f-28 d-block mb-2" />
                Aquí verá cuando comenten su trabajo o cambie de estado.
              </div>
            )}
            <div className="list-group list-group-flush">
              {lista.map((n) => (
                <button key={n.id} className={`list-group-item list-group-item-action ${n.leida ? '' : 'aviso-nuevo'}`} onClick={() => abrir(n)}>
                  <div className="d-flex gap-2">
                    <span className={`avtar avtar-s ${n.leida ? 'bg-light-secondary' : 'bg-light-primary'}`}><i className="ph ph-bell-ringing" /></span>
                    <div>
                      <p className={`mb-0 ${n.leida ? '' : 'f-w-600'}`}>{n.mensaje}</p>
                      <small className="text-muted">{fecha(n.fecha)}</small>
                    </div>
                  </div>
                </button>
              ))}
            </div>
            <a href="/perfil" className="d-block text-center small mt-2" onClick={cerrar}>Configurar avisos por correo</a>
          </div>
        </div>
      )}
    </li>
  );
}
