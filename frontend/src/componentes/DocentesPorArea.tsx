import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useAreas } from '../api/areas';
import { http, textoDeError } from '../api/http';
import type { PerfilDocente } from '../api/tipos';
import { useAvisos } from './Avisos';
import { Modal } from './Modal';
import { Paginacion, usePaginacion } from './Paginacion';

const NIVELES: Record<string, string> = { grado: 'Grado', diplomado: 'Diplomado', especializacion: 'Especialización', maestria: 'Maestría', doctorado: 'Doctorado' };

// Docentes clasificados por sus títulos; de aquí salen los candidatos a revisor
export function DocentesPorArea({ esAdmin }: { esAdmin: boolean }) {
  const areas = useAreas();
  const [perfiles, setPerfiles] = useState<PerfilDocente[]>([]);
  const [area, setArea] = useState('');
  const [editando, setEditando] = useState<PerfilDocente | null>(null);
  const [error, setError] = useState('');

  const cargar = () => http.get<PerfilDocente[]>('/docentes/perfiles').then(setPerfiles).catch((e) => setError(textoDeError(e)));
  useEffect(() => { cargar(); }, []);

  const filtrados = useMemo(() => perfiles.filter((p) => !area || p.areas.some((a) => a.area === area) || p.materias.some((m) => m.area === area)), [perfiles, area]);
  const pagina = usePaginacion(filtrados);

  return (
    <div className="card">
      <div className="card-header d-flex flex-wrap align-items-center justify-content-between gap-3">
        <div className="d-flex align-items-center gap-2">
          <span className="avtar avtar-s bg-light-primary"><i className="ph ph-chalkboard-teacher" /></span>
          <div>
            <h5>Docentes por área de conocimiento</h5>
            <small className="text-muted">Según las materias que dictan este periodo y sus títulos registrados en la SENESCYT. Con esto el sistema propone a los revisores.</small>
          </div>
        </div>
        <select className="form-select form-select-sm w-auto" aria-label="Filtrar por área" value={area} onChange={(e) => setArea(e.target.value)}>
          <option value="">Todas las áreas</option>
          {areas.map((a) => <option key={a.codigo} value={a.codigo}>{a.nombre}</option>)}
        </select>
      </div>
      <div className="card-body">
        {error && <div className="alert alert-danger">{error}</div>}
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead><tr><th>Docente</th><th>Dicta este periodo</th><th>Títulos</th><th>Áreas por título</th>{esAdmin && <th />}</tr></thead>
            <tbody>
              {pagina.visibles.map((p) => (
                <tr key={p.correo}>
                  <td><span className="f-w-500 d-block">{p.nombre}</span><small className="text-muted">{p.correo}</small></td>
                  <td>
                    {p.materias.length === 0 ? <span className="text-muted small">Sin materias técnicas</span> : p.materias.map((m) => (
                      <span key={m.nrc} className="d-block small">{m.nombre} <span className="badge bg-light-success">{m.area_nombre ?? 'Sin área'}</span></span>
                    ))}
                    {p.estudiantes_uic > 0 && <span className="d-block small text-muted mt-1">Tutor UIC de {p.estudiantes_uic}</span>}
                  </td>
                  <td>
                    {p.titulos.map((t) => (
                      <span key={t.titulo} className="d-block small"><span className="badge bg-light-secondary me-1">{NIVELES[t.nivel] ?? t.nivel}</span>{t.titulo}</span>
                    ))}
                  </td>
                  <td>
                    <div className="d-flex flex-wrap gap-1">
                      {p.areas.map((a) => (
                        <span key={a.area} className={`badge ${a.prioridad === 1 ? 'bg-light-success' : 'bg-light-info'}`} title={a.prioridad === 1 ? 'Área principal' : 'Área secundaria'}>
                          {a.prioridad === 1 && <i className="ph ph-star me-1" />}{a.nombre}
                        </span>
                      ))}
                    </div>
                  </td>
                  {esAdmin && <td className="text-end"><button className="btn btn-light-primary btn-sm text-nowrap" onClick={() => setEditando(p)}>Editar áreas</button></td>}
                </tr>
              ))}
            </tbody>
          </table>
          <Paginacion {...pagina} nombre="docentes" />
        </div>
      </div>
      {editando && <EditarAreas perfil={editando} alCerrar={() => setEditando(null)} alGuardar={() => { setEditando(null); cargar(); }} />}
    </div>
  );
}

function EditarAreas({ perfil, alCerrar, alGuardar }: { perfil: PerfilDocente; alCerrar: () => void; alGuardar: () => void }) {
  const avisar = useAvisos();
  const areas = useAreas();
  // 1 principal, 2 secundaria, 0 sin relación
  const [prioridades, setPrioridades] = useState<Record<string, number>>(
    Object.fromEntries(perfil.areas.map((a) => [a.area, a.prioridad])),
  );
  const [error, setError] = useState('');

  const elegir = (codigo: string, prioridad: number) => setPrioridades((actual) => {
    const nuevo = { ...actual, [codigo]: prioridad };
    // Solo puede haber un área principal
    if (prioridad === 1) for (const k of Object.keys(nuevo)) if (k !== codigo && nuevo[k] === 1) nuevo[k] = 2;
    return nuevo;
  });

  const seleccion = Object.entries(prioridades).filter(([, p]) => p > 0).map(([area, prioridad]) => ({ area, prioridad }));
  const valido = seleccion.filter((a) => a.prioridad === 1).length === 1 && seleccion.length <= 4;

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await http.put(`/docentes/perfiles/${encodeURIComponent(perfil.correo)}/areas`, { areas: seleccion });
      avisar(`Áreas de ${perfil.nombre} guardadas`);
      alGuardar();
    } catch (err) {
      setError(textoDeError(err));
    }
  };

  return (
    <Modal titulo={`Áreas de ${perfil.nombre}`} alCerrar={alCerrar}>
      <form className="d-grid gap-3" onSubmit={guardar}>
        <p className="mb-0 small text-muted">Elija un área principal y hasta tres secundarias según sus títulos.</p>
        <div className="list-group">
          {areas.map((a) => (
            <div key={a.codigo} className="list-group-item d-flex flex-wrap align-items-center justify-content-between gap-2">
              <span><span className="f-w-500 d-block">{a.nombre}</span><small className="text-muted">CINE {a.campo_cine}{a.codigo_unesco ? ` · UNESCO ${a.codigo_unesco}` : ''}</small></span>
              <div className="btn-group btn-group-sm" role="group" aria-label={`Relación con ${a.nombre}`}>
                {[[0, 'No'], [2, 'Secundaria'], [1, 'Principal']].map(([valor, texto]) => (
                  <button key={valor} type="button" className={`btn ${(prioridades[a.codigo] ?? 0) === valor ? 'btn-primary' : 'btn-light-secondary'}`}
                    aria-pressed={(prioridades[a.codigo] ?? 0) === valor} onClick={() => elegir(a.codigo, valor as number)}>{texto}</button>
                ))}
              </div>
            </div>
          ))}
        </div>
        {!valido && <small className="text-danger">Debe haber exactamente un área principal y como máximo cuatro áreas.</small>}
        {error && <div className="alert alert-danger py-2 mb-0">{error}</div>}
        <div className="d-flex justify-content-end gap-2">
          <button type="button" className="btn btn-light-secondary" onClick={alCerrar}>Cancelar</button>
          <button className="btn btn-primary" disabled={!valido}>Guardar</button>
        </div>
      </form>
    </Modal>
  );
}
