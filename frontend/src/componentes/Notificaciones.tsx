import { useEffect, useState } from 'react';
import { http } from '../api/http';
import { fecha } from '../api/textos';

type Notificacion = { id: number; trabajo_id: number; mensaje: string; leida: boolean; fecha: string };

// Campana con los avisos del usuario y su preferencia de correo
export function Notificaciones() {
  const [abierto, setAbierto] = useState(false);
  const [lista, setLista] = useState<Notificacion[]>([]);
  const [noLeidas, setNoLeidas] = useState(0);
  const [modo, setModo] = useState('inmediato');

  const cargar = () =>
    http.get<{ no_leidas: number; notificaciones: Notificacion[] }>('/notificaciones')
      .then((r) => { setLista(r.notificaciones); setNoLeidas(r.no_leidas); })
      .catch(() => {});

  useEffect(() => {
    cargar();
    http.get<{ modo: string }>('/notificaciones/preferencias').then((r) => setModo(r.modo)).catch(() => {});
    const intervalo = setInterval(cargar, 15000);
    return () => clearInterval(intervalo);
  }, []);

  const abrir = async (n: Notificacion) => {
    if (!n.leida) await http.patch(`/notificaciones/${n.id}/leida`, {}).catch(() => {});
    setAbierto(false);
    cargar();
    window.location.hash = `#/trabajos/${n.trabajo_id}`;
  };

  const cambiarModo = async (valor: string) => {
    setModo(valor);
    await http.put('/notificaciones/preferencias', { modo: valor }).catch(() => {});
  };

  return (
    <div className="campana">
      <button className="boton boton--claro" onClick={() => setAbierto(!abierto)} aria-expanded={abierto}>
        Avisos {noLeidas > 0 && <span className="contador">{noLeidas}</span>}
      </button>
      {abierto && (
        <div className="campana__panel">
          <div className="campo">
            <label htmlFor="modo">Avisos por correo</label>
            <select id="modo" value={modo} onChange={(e) => cambiarModo(e.target.value)}>
              <option value="inmediato">Inmediatos</option>
              <option value="resumen_diario">Resumen diario</option>
            </select>
          </div>
          {lista.length === 0 && <p className="suave">No tiene avisos</p>}
          <ul className="lista">
            {lista.map((n) => (
              <li key={n.id}>
                <button className={`aviso-item ${n.leida ? '' : 'aviso-item--nuevo'}`} onClick={() => abrir(n)}>
                  <span>{n.mensaje}</span>
                  <small className="suave">{fecha(n.fecha)}</small>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
