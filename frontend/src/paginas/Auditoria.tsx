import { useEffect, useState, type FormEvent } from 'react';
import { http, textoDeError } from '../api/http';
import { fecha } from '../api/textos';
import { Paginacion, usePaginacion } from '../componentes/Paginacion';
import { Vacio } from '../componentes/Vacio';

type Registro = { id: number; tipo: string; trabajo_id: number | null; actor: string | null; fecha: string; hash: string };

export function Auditoria() {
  const [registros, setRegistros] = useState<Registro[]>([]);
  const [trabajo, setTrabajo] = useState('');
  const [error, setError] = useState('');
  const pagina = usePaginacion(registros, 25);

  const cargar = async (e?: FormEvent) => {
    e?.preventDefault();
    try {
      setRegistros(await http.get<Registro[]>(`/auditoria?limite=200${trabajo ? `&trabajo_id=${trabajo}` : ''}`));
      setError('');
    } catch (err) {
      setError(textoDeError(err));
    }
  };

  useEffect(() => { cargar(); }, []);

  return (
    <div className="card">
      <div className="card-header d-flex flex-wrap align-items-center justify-content-between gap-3">
        <div>
          <h5>Bitácora de auditoría</h5>
          <small className="text-muted">Registro inmutable de las acciones. Cada entrada se encadena con la anterior mediante un hash, así cualquier alteración se detecta.</small>
        </div>
        <form className="d-flex gap-2" onSubmit={cargar}>
          <input id="a-trabajo" className="form-control form-control-sm" style={{ width: 150 }} type="number" min={1} placeholder="N.º de trabajo"
            aria-label="Filtrar por número de trabajo" value={trabajo} onChange={(e) => setTrabajo(e.target.value)} />
          <button className="btn btn-primary btn-sm"><i className="ph ph-funnel me-1" />Filtrar</button>
        </form>
      </div>
      <div className="card-body">
        {error && <div className="alert alert-danger">{error}</div>}
        {registros.length === 0 && !error ? <Vacio icono="ph-list-magnifying-glass" titulo="Sin registros" texto="Pruebe con otro número de trabajo." /> : (
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead><tr><th>Fecha</th><th>Evento</th><th>Trabajo</th><th>Persona</th><th>Hash</th></tr></thead>
              <tbody>
                {pagina.visibles.map((r) => (
                  <tr key={r.id}>
                    <td className="text-nowrap">{fecha(r.fecha)}</td>
                    <td><span className="badge bg-light-primary">{r.tipo}</span></td>
                    <td>{r.trabajo_id ? <a href={`/trabajos/${r.trabajo_id}`}>#{r.trabajo_id}</a> : '—'}</td>
                    <td>{r.actor ?? 'Sistema'}</td>
                    <td><code className="small">{r.hash.slice(0, 12)}</code></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Paginacion {...pagina} nombre="registros" />
          </div>
        )}
      </div>
    </div>
  );
}
