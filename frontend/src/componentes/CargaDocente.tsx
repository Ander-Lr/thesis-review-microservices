import { useEffect, useMemo, useState } from 'react';
import { useAreas } from '../api/areas';
import { http, textoDeError } from '../api/http';
import type { CargaDocente as Fila } from '../api/tipos';
import { useAvisos } from './Avisos';
import { Paginacion, usePaginacion } from './Paginacion';

// Distributivo del periodo: cada materia técnica con su área y quien la dicta
export function CargaDocente({ esAdmin }: { esAdmin: boolean }) {
  const avisar = useAvisos();
  const areas = useAreas();
  const [filas, setFilas] = useState<Fila[]>([]);
  const [error, setError] = useState('');
  const [pao, setPao] = useState('');

  useEffect(() => { http.get<Fila[]>('/carga-docente').then(setFilas).catch((e) => setError(textoDeError(e))); }, []);

  const filtradas = useMemo(() => filas.filter((f) => !pao || f.pao === Number(pao)), [filas, pao]);
  const pagina = usePaginacion(filtradas);
  const paos = [...new Set(filas.map((f) => f.pao))];

  const cambiarArea = async (codigo: string, area: string) => {
    try {
      const nuevas = await http.put<Fila[]>(`/asignaturas/${encodeURIComponent(codigo)}/area`, { area: area || null });
      setFilas((lista) => lista.map((f) => nuevas.find((n) => n.nrc === f.nrc) ?? f));
      avisar('Área de la materia guardada; la afinidad de quien la dicta se actualizó');
    } catch (e) {
      avisar(textoDeError(e), 'error');
    }
  };

  return (
    <div className="card">
      <div className="card-header d-flex flex-wrap align-items-center justify-content-between gap-3">
        <div className="d-flex align-items-center gap-2">
          <span className="avtar avtar-s bg-light-primary"><i className="ph ph-calendar-check" /></span>
          <div>
            <h5>Carga docente del periodo 202651</h5>
            <small className="text-muted">Materias técnicas de Tecnologías de la Información y su área. Quien dicta una materia del área es el primer candidato a revisor.</small>
          </div>
        </div>
        <select className="form-select form-select-sm w-auto" aria-label="Filtrar por PAO" value={pao} onChange={(e) => setPao(e.target.value)}>
          <option value="">Todos los PAO</option>
          {paos.map((p) => <option key={p} value={p}>PAO {p}</option>)}
        </select>
      </div>
      <div className="card-body">
        {error && <div className="alert alert-danger">{error}</div>}
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead><tr><th>PAO</th><th>NRC</th><th>Materia</th><th>Docente</th><th>Área</th></tr></thead>
            <tbody>
              {pagina.visibles.map((f) => (
                <tr key={f.nrc}>
                  <td>{f.pao}</td>
                  <td><code className="small">{f.nrc}</code></td>
                  <td><span className="f-w-500 d-block">{f.nombre}</span><small className="text-muted">{f.codigo}</small></td>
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
          <Paginacion {...pagina} nombre="materias" />
        </div>
      </div>
    </div>
  );
}
