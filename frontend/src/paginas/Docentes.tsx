import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useAreas } from '../api/areas';
import { http, textoDeError, type Usuario } from '../api/http';
import type { PerfilDocente } from '../api/tipos';
import { useAvisos } from '../componentes/Avisos';
import { Modal } from '../componentes/Modal';
import { Paginacion, usePaginacion } from '../componentes/Paginacion';

const sinTildes = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const NIVELES: Record<string, string> = { grado: 'Grado', diplomado: 'Diplomado', especializacion: 'Especialización', maestria: 'Maestría', doctorado: 'Doctorado' };

// Docentes clasificados por lo que dictan y por sus títulos; de aquí salen los candidatos a revisor
export function Docentes({ usuario }: { usuario: Usuario }) {
  const esAdmin = usuario.roles.includes('administrador');
  const areas = useAreas();
  const [perfiles, setPerfiles] = useState<PerfilDocente[]>([]);
  const [area, setArea] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [orden, setOrden] = useState<'nombre' | 'carga'>('nombre');
  const [editando, setEditando] = useState<PerfilDocente | null>(null);
  const [error, setError] = useState('');

  const cargar = () => http.get<PerfilDocente[]>('/docentes/perfiles').then(setPerfiles).catch((e) => setError(textoDeError(e)));
  useEffect(() => { cargar(); }, []);

  const enArea = (p: PerfilDocente, codigo: string) => p.areas.some((a) => a.area === codigo) || p.materias.some((m) => m.area === codigo);
  const filtrados = useMemo(() => {
    const texto = sinTildes(busqueda.trim());
    return perfiles
      .filter((p) => !area || enArea(p, area))
      .filter((p) => !texto || sinTildes(`${p.nombre} ${p.correo} ${p.materias.map((m) => m.nombre).join(' ')}`).includes(texto))
      // Por carga: más horas de clase primero y, a igual horas, más estudiantes de titulación
      .sort((a, b) => (orden === 'carga' ? b.horas_semanales - a.horas_semanales || b.estudiantes_uic - a.estudiantes_uic : 0)
        || a.nombre.localeCompare(b.nombre, 'es'));
  }, [perfiles, area, busqueda, orden]);
  const maxHoras = Math.max(20, ...perfiles.map((p) => p.horas_semanales));
  const pagina = usePaginacion(filtrados);

  return (
    <>
      {/* Una tarjeta por área: muestra cuántos docentes hay y filtra con un clic */}
      <div className="row g-3 mb-3">
        <div className="col-6 col-md-4 col-xl-3">
          <button className={`card mb-0 w-100 text-start tarjeta-filtro ${area === '' ? 'activa' : ''}`} onClick={() => setArea('')} aria-pressed={area === ''}>
            <span className="card-body py-3 d-block">
              <span className="d-block text-muted small">Todas las áreas</span>
              <span className="h4 mb-0">{perfiles.length}</span> <span className="text-muted small">docentes</span>
            </span>
          </button>
        </div>
        {areas.map((a) => {
          const cuantos = perfiles.filter((p) => enArea(p, a.codigo)).length;
          return (
            <div key={a.codigo} className="col-6 col-md-4 col-xl-3">
              <button className={`card mb-0 w-100 text-start tarjeta-filtro ${area === a.codigo ? 'activa' : ''}`} onClick={() => setArea(area === a.codigo ? '' : a.codigo)} aria-pressed={area === a.codigo}>
                <span className="card-body py-3 d-block">
                  <span className="d-block text-muted small text-truncate" title={a.nombre}>{a.nombre}</span>
                  <span className="h4 mb-0">{cuantos}</span> <span className="text-muted small">docentes</span>
                </span>
              </button>
            </div>
          );
        })}
      </div>
    <div className="card">
      <div className="card-header d-flex flex-wrap align-items-center justify-content-between gap-3">
        <div>
          <h5 className="mb-1">{area ? areas.find((a) => a.codigo === area)?.nombre : 'Todos los docentes'}</h5>
          <small className="text-muted">Lo que dictan este periodo pesa más que sus títulos al proponer revisores.</small>
        </div>
        <div className="d-flex flex-wrap gap-2">
          <select className="form-select form-select-sm w-auto" aria-label="Ordenar docentes" value={orden} onChange={(e) => setOrden(e.target.value as 'nombre' | 'carga')}>
            <option value="nombre">Ordenar por nombre</option>
            <option value="carga">Mayor carga primero</option>
          </select>
          <div className="buscador">
            <i className="ph ph-magnifying-glass" />
            <input className="form-control form-control-sm" type="search" placeholder="Buscar docente o materia" aria-label="Buscar docente o materia"
              value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
          </div>
        </div>
      </div>
      <div className="card-body">
        {error && <div className="alert alert-danger">{error}</div>}
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead><tr><th>Docente</th><th>Dicta este periodo</th><th style={{ minWidth: 150 }}>Carga laboral</th><th>Títulos</th><th>Áreas por título</th>{esAdmin && <th />}</tr></thead>
            <tbody>
              {pagina.visibles.map((p) => (
                <tr key={p.correo}>
                  <td><span className="f-w-500 d-block">{p.nombre}</span><small className="text-muted">{p.correo}</small></td>
                  <td>
                    {p.materias.length === 0 ? <span className="text-muted small">Sin materias técnicas</span> : p.materias.map((m) => (
                      <span key={m.nrc} className="d-block small">{m.nombre} <span className="badge bg-light-success">{m.area_nombre ?? 'Sin área'}</span></span>
                    ))}
                  </td>
                  <td className="carga-docente">
                    <div className="d-flex align-items-baseline gap-1">
                      <span className="carga-horas">{p.horas_semanales}</span><span className="text-muted">h/sem.</span>
                    </div>
                    <div className="progress my-1" style={{ height: 6 }} role="progressbar" aria-label={`Horas de clase de ${p.nombre}`}
                      aria-valuenow={p.horas_semanales} aria-valuemin={0} aria-valuemax={maxHoras}>
                      <div className={`progress-bar ${p.horas_semanales >= 16 ? 'bg-warning' : ''}`} style={{ width: `${(p.horas_semanales / maxHoras) * 100}%` }} />
                    </div>
                    <span className={`badge ${p.estudiantes_uic > 0 ? 'bg-light-primary' : 'bg-light-secondary'}`}>
                      {p.estudiantes_uic > 0 ? `Tutor UIC de ${p.estudiantes_uic}` : 'Sin tutorías UIC'}
                    </span>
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
          {filtrados.length === 0 && <p className="text-muted text-center py-4 mb-0">Ningún docente coincide con la búsqueda.</p>}
          <Paginacion {...pagina} nombre="docentes" />
        </div>
      </div>
      {editando && <EditarAreas perfil={editando} alCerrar={() => setEditando(null)} alGuardar={() => { setEditando(null); cargar(); }} />}
    </div>
    </>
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
