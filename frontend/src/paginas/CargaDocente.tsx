import { useEffect, useMemo, useState } from 'react';
import { useAreas } from '../api/areas';
import { http, textoDeError, type Usuario } from '../api/http';
import type { CargaDocente as Fila } from '../api/tipos';
import { useAvisos } from '../componentes/Avisos';
import { Paginacion, usePaginacion } from '../componentes/Paginacion';

const sinTildes = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Distributivo del periodo: cada materia técnica con sus horas, su área y quien la dicta
export function CargaDocente({ usuario }: { usuario: Usuario }) {
  const avisar = useAvisos();
  const areas = useAreas();
  const esAdmin = usuario.roles.includes('administrador');
  const [filas, setFilas] = useState<Fila[]>([]);
  const [error, setError] = useState('');
  const [pao, setPao] = useState<number | null>(null);
  const [area, setArea] = useState('');
  const [busqueda, setBusqueda] = useState('');

  useEffect(() => { http.get<Fila[]>('/carga-docente').then(setFilas).catch((e) => setError(textoDeError(e))); }, []);

  const filtradas = useMemo(() => {
    const texto = sinTildes(busqueda.trim());
    return filas
      .filter((f) => pao === null || f.pao === pao)
      .filter((f) => !area || f.area === area)
      .filter((f) => !texto || sinTildes(`${f.nombre} ${f.docente} ${f.nrc} ${f.codigo}`).includes(texto));
  }, [filas, pao, area, busqueda]);
  const pagina = usePaginacion(filtradas);
  const paos = [...new Set(filas.map((f) => f.pao))].sort((a, b) => a - b);

  const resumen = [
    { titulo: 'Materias', valor: filtradas.length, icono: 'ph-books' },
    { titulo: 'Horas por semana', valor: filtradas.reduce((s, f) => s + (f.horas ?? 0), 0), icono: 'ph-clock' },
    { titulo: 'Docentes', valor: new Set(filtradas.map((f) => f.correo)).size, icono: 'ph-chalkboard-teacher' },
  ];

  const cambiarArea = async (codigo: string, nueva: string) => {
    try {
      const nuevas = await http.put<Fila[]>(`/asignaturas/${encodeURIComponent(codigo)}/area`, { area: nueva || null });
      setFilas((lista) => lista.map((f) => nuevas.find((n) => n.nrc === f.nrc) ?? f));
      avisar('Área de la materia guardada; la afinidad de quien la dicta se actualizó');
    } catch (e) {
      avisar(textoDeError(e), 'error');
    }
  };

  return (
    <>
      <div className="row g-3 mb-3">
        {resumen.map((r) => (
          <div key={r.titulo} className="col-md-4">
            <div className="card mb-0"><div className="card-body py-3 d-flex align-items-center gap-3">
              <span className="avtar avtar-s bg-light-primary"><i className={`ph ${r.icono}`} /></span>
              <div><span className="h4 mb-0 d-block">{r.valor}</span><small className="text-muted">{r.titulo}</small></div>
            </div></div>
          </div>
        ))}
      </div>

      <div className="card">
        <div className="card-header d-grid gap-3">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
            <div>
              <h5 className="mb-1">Periodo 202651 · Tecnologías de la Información</h5>
              <small className="text-muted">Quien dicta una materia del área de la tesis es el primer candidato a revisor.</small>
            </div>
            <div className="d-flex flex-wrap gap-2">
              <select className="form-select form-select-sm w-auto" aria-label="Filtrar por área" value={area} onChange={(e) => setArea(e.target.value)}>
                <option value="">Todas las áreas</option>
                {areas.map((a) => <option key={a.codigo} value={a.codigo}>{a.nombre}</option>)}
              </select>
              <div className="buscador">
                <i className="ph ph-magnifying-glass" />
                <input className="form-control form-control-sm" type="search" placeholder="Buscar materia, docente o NRC" aria-label="Buscar materia, docente o NRC"
                  value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
              </div>
            </div>
          </div>
          <div className="d-flex flex-wrap gap-2" role="group" aria-label="Filtrar por PAO">
            <button className={`btn btn-sm ${pao === null ? 'btn-primary' : 'btn-light-secondary'}`} onClick={() => setPao(null)} aria-pressed={pao === null}>Todos</button>
            {paos.map((p) => (
              <button key={p} className={`btn btn-sm ${pao === p ? 'btn-primary' : 'btn-light-secondary'}`} onClick={() => setPao(pao === p ? null : p)} aria-pressed={pao === p}>PAO {p}</button>
            ))}
          </div>
        </div>
        <div className="card-body">
          {error && <div className="alert alert-danger">{error}</div>}
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead><tr><th>PAO</th><th>NRC</th><th>Materia</th><th className="text-center">Horas/sem.</th><th>Docente</th><th>Área</th></tr></thead>
              <tbody>
                {pagina.visibles.map((f) => (
                  <tr key={f.nrc}>
                    <td>{f.pao}</td>
                    <td><code className="small">{f.nrc}</code></td>
                    <td><span className="f-w-500 d-block">{f.nombre}</span><small className="text-muted">{f.codigo}</small></td>
                    <td className="text-center">{f.horas ?? '—'}</td>
                    <td>{f.docente}</td>
                    <td style={{ minWidth: 220 }}>{esAdmin ? (
                      <select className="form-select form-select-sm" aria-label={`Área de ${f.nombre}`} value={f.area ?? ''} onChange={(e) => cambiarArea(f.codigo, e.target.value)}>
                        <option value="">Sin área</option>
                        {areas.map((a) => <option key={a.codigo} value={a.codigo}>{a.nombre}</option>)}
                      </select>
                    ) : <span className="badge bg-light-success">{f.area_nombre ?? 'Sin área'}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filtradas.length === 0 && <p className="text-muted text-center py-4 mb-0">Ninguna materia coincide con los filtros.</p>}
            <Paginacion {...pagina} nombre="materias" />
          </div>
        </div>
      </div>
    </>
  );
}
