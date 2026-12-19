import { useEffect, useState, type FormEvent } from 'react';
import { http, textoDeError, type Usuario } from '../api/http';
import { nombreArea, useAreas } from '../api/areas';
import { ESTADOS } from '../api/textos';
import type { Area, Persona, SugerenciaArea } from '../api/tipos';
import { useAvisos } from '../componentes/Avisos';
import { Estado } from '../componentes/Estado';
import { GuiaRol } from '../componentes/GuiaRol';
import { navegar } from '../api/ruta';
import { Modal } from '../componentes/Modal';
import { Paginacion, usePaginacion } from '../componentes/Paginacion';
import { ResumenTrabajos } from '../componentes/ResumenTrabajos';

const VACIOS = { titulo: '', estado: '', estudiante: '', tutor: '', area: '' };

// Qué significa una lista vacía para cada rol
function mensajeSinTrabajos(roles: string[]) {
  if (roles.includes('director_carrera')) return 'Registre el primero con "Nuevo trabajo" cuando se apruebe un perfil.';
  if (roles.includes('docente')) return 'Aquí aparecerán los trabajos donde lo asignen como tutor, oponente o revisor.';
  if (roles.includes('estudiante')) return 'Su director de carrera registra su trabajo cuando se aprueba su perfil.';
  return 'Cuando se registre un trabajo aparecerá aquí.';
}

type Fila = { id: number; titulo: string; estado: string; periodo: string; area: string | null; estudiantes: Persona[]; tutor: Persona | null };

// La búsqueda usa GraphQL para pedir solo los campos que muestra la tabla
const CONSULTA = `query Buscar($estado: String, $titulo: String, $estudiante: String, $tutor: String, $area: String) {
  trabajos(estado: $estado, titulo: $titulo, estudiante: $estudiante, tutor: $tutor, area: $area) {
    id titulo estado periodo area estudiantes { id nombre } tutor { id nombre }
  }
}`;

export function Trabajos({ usuario }: { usuario: Usuario }) {
  const [filas, setFilas] = useState<Fila[]>([]);
  const [filtros, setFiltros] = useState(VACIOS);
  const [error, setError] = useState('');
  const [creando, setCreando] = useState(false);
  const [cargando, setCargando] = useState(true);
  const esDirector = usuario.roles.includes('director_carrera');
  const areas = useAreas();
  const pagina = usePaginacion(filas);

  const buscar = async (e?: FormEvent, valores = filtros) => {
    e?.preventDefault();
    setError('');
    setCargando(true);
    try {
      const variables = Object.fromEntries(Object.entries(valores).filter(([, v]) => v));
      const r = await http.post<{ data?: { trabajos: Fila[] }; errors?: { message: string }[] }>('/trabajos/graphql', { query: CONSULTA, variables });
      if (r.errors?.length) throw new Error('No se pudo buscar');
      setFilas(r.data?.trabajos ?? []);
    } catch (err) {
      setError(textoDeError(err));
    } finally {
      setCargando(false);
    }
  };

  const limpiar = () => { setFiltros(VACIOS); buscar(undefined, VACIOS); };
  const hayFiltros = Object.values(filtros).some(Boolean);


  useEffect(() => { buscar(); }, []);

  return (
    <>
      <GuiaRol roles={usuario.roles} />
      <ResumenTrabajos filas={filas} roles={usuario.roles} usuarioId={usuario.id} cargando={cargando} />

      <div className="card">
        <div className="card-header d-flex flex-wrap align-items-center justify-content-between gap-2">
          <div>
            <h5>Trabajos de integración curricular</h5>
            <small className="text-muted">Filtre la lista y abra un trabajo para ver sus versiones y observaciones</small>
          </div>
          {esDirector && <button className="btn btn-primary" onClick={() => setCreando(true)}><i className="ph ph-plus me-1" /> Nuevo trabajo</button>}
        </div>
        <div className="card-body">
          <form className="row g-3 align-items-end mb-4 filtros" onSubmit={buscar}>
            <div className="col-md-6 col-xl-4"><label className="form-label" htmlFor="f-titulo">Título</label>
              <input id="f-titulo" className="form-control" placeholder="Buscar por título" value={filtros.titulo} onChange={(e) => setFiltros({ ...filtros, titulo: e.target.value })} /></div>
            <div className="col-md-6 col-xl-3"><label className="form-label" htmlFor="f-estudiante">Estudiante</label>
              <input id="f-estudiante" className="form-control" placeholder="Nombre del estudiante" value={filtros.estudiante} onChange={(e) => setFiltros({ ...filtros, estudiante: e.target.value })} /></div>
            <div className="col-md-6 col-xl-3"><label className="form-label" htmlFor="f-tutor">Tutor</label>
              <input id="f-tutor" className="form-control" placeholder="Nombre del tutor" value={filtros.tutor} onChange={(e) => setFiltros({ ...filtros, tutor: e.target.value })} /></div>
            <div className="col-md-6 col-xl-4"><label className="form-label" htmlFor="f-area">Área de conocimiento</label>
              <select id="f-area" className="form-select" value={filtros.area} onChange={(e) => setFiltros({ ...filtros, area: e.target.value })}>
                <option value="">Todas</option>
                {areas.map((a) => <option key={a.codigo} value={a.codigo}>{a.nombre}</option>)}
              </select></div>
            <div className="col-md-6 col-xl-3"><label className="form-label" htmlFor="f-estado">Estado</label>
              <select id="f-estado" className="form-select" value={filtros.estado} onChange={(e) => setFiltros({ ...filtros, estado: e.target.value })}>
                <option value="">Todos</option>
                {Object.entries(ESTADOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select></div>
            <div className="col-md-12 col-xl-2 d-flex gap-2 ms-xl-auto">
              <button className="btn btn-primary flex-grow-1"><i className="ph ph-magnifying-glass me-1" /> Buscar</button>
              {hayFiltros && <button type="button" className="btn btn-light-secondary" onClick={limpiar} title="Limpiar filtros" aria-label="Limpiar filtros"><i className="ph ph-x" /></button>}
            </div>
          </form>
          {error && <div className="alert alert-danger">{error}</div>}
          {cargando ? <p className="text-muted mb-0"><span className="spinner-border spinner-border-sm me-2" />Cargando trabajos</p> : filas.length === 0 ? (
            <div className="text-center py-5">
              <span className="avtar avtar-xl bg-light-primary mb-3"><i className="ph ph-folder-open f-28" /></span>
              <h6>{hayFiltros ? 'Ningún trabajo coincide con la búsqueda' : 'Todavía no hay trabajos'}</h6>
              <p className="text-muted mb-0">{hayFiltros ? 'Pruebe con otros filtros o límpielos.' : mensajeSinTrabajos(usuario.roles)}</p>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover mb-0">
                <thead><tr><th>Título</th><th>Área</th><th>Estudiantes</th><th>Tutor</th><th>Periodo</th><th>Estado</th></tr></thead>
                <tbody>
                  {pagina.visibles.map((t) => (
                    <tr key={t.id} className="fila-clic" onClick={(e) => { if (!(e.target as HTMLElement).closest('a')) navegar(`/trabajos/${t.id}`); }}>
                      <td><a className="link-dark f-w-500" href={`/trabajos/${t.id}`}>{t.titulo}</a></td>
                      <td>{t.area ? <span className="badge bg-light-info" title={nombreArea(areas, t.area)}>{nombreArea(areas, t.area)}</span> : <span className="text-muted">Sin área</span>}</td>
                      <td>{t.estudiantes.map((e) => e.nombre).join(', ')}</td>
                      <td>{t.tutor?.nombre ?? <span className="text-muted">Sin asignar</span>}</td>
                      <td>{t.periodo}</td>
                      <td><Estado valor={t.estado} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Paginacion {...pagina} nombre="trabajos" />
            </div>
          )}
        </div>
      </div>
      {creando && <NuevoTrabajo areas={areas} alCerrar={() => setCreando(false)} alCrear={() => { setCreando(false); buscar(); }} />}
    </>
  );
}

function NuevoTrabajo({ areas, alCerrar, alCrear }: { areas: Area[]; alCerrar: () => void; alCrear: () => void }) {
  const avisar = useAvisos();
  const [estudiantes, setEstudiantes] = useState<Persona[]>([]);
  const [datos, setDatos] = useState({ titulo: '', periodo: '2026 II', nrc: '', area: '' });
  const [sugerencias, setSugerencias] = useState<SugerenciaArea[]>([]);
  const [elegidos, setElegidos] = useState<number[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    http.get<Persona[]>('/usuarios?tipo=estudiante').then(setEstudiantes).catch((e) => setError(textoDeError(e)));
  }, []);

  // Sugiere el área a partir del título mientras se escribe; la decisión final es del director
  useEffect(() => {
    const titulo = datos.titulo.trim();
    if (titulo.length < 10) { setSugerencias([]); return; }
    const espera = setTimeout(() => {
      http.get<SugerenciaArea[]>(`/areas/sugerencia?titulo=${encodeURIComponent(titulo)}`).then(setSugerencias).catch(() => setSugerencias([]));
    }, 400);
    return () => clearTimeout(espera);
  }, [datos.titulo]);

  const alternar = (id: number) =>
    setElegidos((lista) => (lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id].slice(-2)));

  const crear = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await http.post('/trabajos', { ...datos, nrc: datos.nrc || undefined, estudiantes: elegidos });
      avisar('Trabajo creado');
      alCrear();
    } catch (err) {
      setError(textoDeError(err));
    }
  };

  return (
    <Modal titulo="Nuevo trabajo con perfil aprobado" alCerrar={alCerrar}>
      <form className="row g-3" onSubmit={crear}>
        <div className="col-12">
          <label className="form-label" htmlFor="n-titulo">Título del trabajo</label>
          <input id="n-titulo" className="form-control" required minLength={10} placeholder="Tal como consta en el perfil aprobado"
            value={datos.titulo} onChange={(e) => setDatos({ ...datos, titulo: e.target.value })} />
        </div>
        <div className="col-12">
          <label className="form-label" htmlFor="n-area">Área de conocimiento</label>
          <select id="n-area" className="form-select" required value={datos.area} onChange={(e) => setDatos({ ...datos, area: e.target.value })} aria-describedby="n-area-ayuda">
            <option value="">Elija el área del tema</option>
            {areas.map((a) => <option key={a.codigo} value={a.codigo}>{a.nombre}</option>)}
          </select>
          <div id="n-area-ayuda" className="form-text">Con el área el sistema propone a los revisores que tienen títulos afines.</div>
          {sugerencias.length > 0 && (
            <div className="sugerencias mt-2" aria-live="polite">
              <small className="text-muted d-block mb-1"><i className="ph ph-sparkle me-1" />Según el título, el tema encaja en</small>
              <div className="d-flex flex-wrap gap-2">
                {sugerencias.map((s) => (
                  <button key={s.codigo} type="button" className={`btn btn-sm ${datos.area === s.codigo ? 'btn-primary' : 'btn-light-primary'}`}
                    title={`Coincide con ${s.coincidencias.join(', ')}`} onClick={() => setDatos({ ...datos, area: s.codigo })}>
                    {datos.area === s.codigo && <i className="ph ph-check me-1" />}{s.nombre}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="col-md-6">
          <label className="form-label" htmlFor="n-periodo">Periodo</label>
          <input id="n-periodo" className="form-control" required value={datos.periodo} onChange={(e) => setDatos({ ...datos, periodo: e.target.value })} />
        </div>
        <div className="col-md-6">
          <label className="form-label" htmlFor="n-nrc">NRC <span className="text-muted">(opcional)</span></label>
          <input id="n-nrc" className="form-control" value={datos.nrc} onChange={(e) => setDatos({ ...datos, nrc: e.target.value })} />
        </div>
        <fieldset className="col-12">
          <legend className="form-label fs-6 mb-2">Estudiantes <span className="text-muted">(uno o dos)</span></legend>
          {estudiantes.length === 0 && <p className="text-muted small mb-0">No hay estudiantes con rol en su carrera.</p>}
          <div className="list-group">
            {estudiantes.map((p) => (
              <label key={p.id} className={`list-group-item d-flex align-items-center gap-2 ${elegidos.includes(p.id) ? 'active-suave' : ''}`}>
                <input className="form-check-input m-0" type="checkbox" checked={elegidos.includes(p.id)} onChange={() => alternar(p.id)} />
                <span>{p.nombre}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {error && <div className="col-12"><div className="alert alert-danger py-2 mb-0">{error}</div></div>}
        <div className="col-12 d-flex justify-content-end gap-2">
          <button type="button" className="btn btn-light-secondary" onClick={alCerrar}>Cancelar</button>
          <button className="btn btn-primary" disabled={elegidos.length === 0 || !datos.area}>Crear trabajo</button>
        </div>
      </form>
    </Modal>
  );
}
