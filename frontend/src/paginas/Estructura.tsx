import { useEffect, useState } from 'react';
import { http, textoDeError, type Usuario } from '../api/http';
import type { Carrera } from '../api/tipos';
import { useAvisos } from '../componentes/Avisos';

type Sede = { id: number; nombre: string };
type Departamento = { id: number; nombre: string; sede_id: number };

// Consulta de sedes y carreras, el administrador además ajusta los parámetros
export function Estructura({ usuario }: { usuario: Usuario }) {
  const avisar = useAvisos();
  const [sedes, setSedes] = useState<Sede[]>([]);
  const [departamentos, setDepartamentos] = useState<Departamento[]>([]);
  const [carreras, setCarreras] = useState<Carrera[]>([]);
  const [sedeId, setSedeId] = useState<number | null>(null);
  const esAdmin = usuario.roles.includes('administrador');

  const cargar = () => {
    http.get<Sede[]>('/sedes').then(setSedes).catch(() => {});
    http.get<Departamento[]>('/departamentos').then(setDepartamentos).catch(() => {});
    http.get<Carrera[]>('/carreras').then(setCarreras).catch(() => {});
  };
  useEffect(cargar, []);

  const guardar = async (c: Carrera) => {
    try {
      const { norma_citacion, paginas_min, paginas_max, umbral_similitud, requiere_oponente } = c;
      await http.put(`/carreras/${c.id}/parametros`, { norma_citacion, paginas_min, paginas_max, umbral_similitud, requiere_oponente });
      avisar(`Parámetros de ${c.nombre} guardados`);
    } catch (e) {
      avisar(textoDeError(e), 'error');
    }
  };

  const editar = (id: number, cambio: Partial<Carrera>) => setCarreras((lista) => lista.map((c) => (c.id === id ? { ...c, ...cambio } : c)));

  // Empieza en la sede de la carrera con la que se ingresó, para no tener que bajar a buscarla
  const sedeDeUsuario = departamentos.find((d) => d.id === carreras.find((c) => c.id === usuario.carrera_id)?.departamento_id)?.sede_id;
  const sedeElegida = sedeId ?? sedeDeUsuario ?? sedes[0]?.id;

  return (
    <>
      <ul className="nav nav-pills gap-2 mb-3" role="tablist" aria-label="Sedes">
        {sedes.map((s) => (
          <li key={s.id} className="nav-item" role="presentation">
            <button role="tab" aria-selected={s.id === sedeElegida} className={`nav-link ${s.id === sedeElegida ? 'active' : 'bg-white'}`} onClick={() => setSedeId(s.id)}>
              <i className="ph ph-map-pin me-1" />{s.nombre}
            </button>
          </li>
        ))}
      </ul>
      {sedes.filter((s) => s.id === sedeElegida).map((s) => (
        <div key={s.id} className="card">
          <div className="card-header d-flex align-items-center gap-2">
            <span className="avtar avtar-s bg-light-primary"><i className="ph ph-map-pin" /></span>
            <div>
              <h5>{s.nombre}</h5>
              <small className="text-muted">{esAdmin ? 'Ajuste los parámetros y guarde cada carrera' : 'Parámetros con los que se revisan los trabajos de cada carrera'}</small>
            </div>
          </div>
          <div className="card-body d-grid gap-4">
            {departamentos.filter((d) => d.sede_id === s.id).map((d) => (
              <div key={d.id}>
                <h6 className="mb-3"><i className="ph ph-buildings me-2 text-primary" />{d.nombre}</h6>
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0 tabla-parametros">
                    <thead><tr><th>Carrera</th><th>Modalidad</th><th>Citación</th><th>Páginas mín.</th><th>Páginas máx.</th><th>Similitud máx.</th><th>Oponente</th>{esAdmin && <th />}</tr></thead>
                    <tbody>
                      {carreras.filter((c) => c.departamento_id === d.id).map((c) => (
                        <tr key={c.id}>
                          <td className="f-w-500">{c.nombre}</td>
                          <td><span className="badge bg-light-secondary text-capitalize">{c.modalidad}</span></td>
                          <td>{esAdmin ? (
                            <select className="form-select form-select-sm" aria-label="Norma de citación" value={c.norma_citacion} onChange={(e) => editar(c.id, { norma_citacion: e.target.value })}>
                              <option>APA 7</option><option>IEEE</option>
                            </select>) : c.norma_citacion}</td>
                          <td>{esAdmin ? <input className="form-control form-control-sm" aria-label="Páginas mínimo" type="number" value={c.paginas_min} onChange={(e) => editar(c.id, { paginas_min: Number(e.target.value) })} /> : c.paginas_min}</td>
                          <td>{esAdmin ? <input className="form-control form-control-sm" aria-label="Páginas máximo" type="number" value={c.paginas_max} onChange={(e) => editar(c.id, { paginas_max: Number(e.target.value) })} /> : c.paginas_max}</td>
                          <td>{esAdmin ? (
                            <div className="input-group input-group-sm">
                              <input className="form-control" aria-label="Similitud máxima" type="number" value={c.umbral_similitud} onChange={(e) => editar(c.id, { umbral_similitud: Number(e.target.value) })} />
                              <span className="input-group-text">%</span>
                            </div>) : `${c.umbral_similitud} %`}</td>
                          <td>{esAdmin
                            ? <div className="form-check form-switch mb-0"><input className="form-check-input" type="checkbox" role="switch" aria-label="Requiere oponente" checked={c.requiere_oponente} onChange={(e) => editar(c.id, { requiere_oponente: e.target.checked })} /></div>
                            : <span className={`badge ${c.requiere_oponente ? 'bg-light-success' : 'bg-light-secondary'}`}>{c.requiere_oponente ? 'Sí' : 'No'}</span>}</td>
                          {esAdmin && <td><button className="btn btn-primary btn-sm" onClick={() => guardar(c)}>Guardar</button></td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}
