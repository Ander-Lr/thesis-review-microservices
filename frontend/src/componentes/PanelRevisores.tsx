import { useEffect, useState, type FormEvent } from 'react';
import { http, textoDeError } from '../api/http';
import type { Candidato, PropuestaRevisores, Trabajo } from '../api/tipos';
import { useAvisos } from './Avisos';
import { Modal } from './Modal';

const ESTADOS_CON_REVISORES = ['version_final', 'revision_oponente', 'sustentacion_programada'];
const COLOR_AFINIDAD: Record<number, string> = { 1: 'bg-light-success', 2: 'bg-light-info', 3: 'bg-light-info', 4: 'bg-light-secondary' };

type Props = { trabajo: Trabajo; esDirector: boolean; alCambiar: () => void };

// Revisores del trabajo: el sistema propone según el área y el director confirma o cambia
export function PanelRevisores({ trabajo, esDirector, alCambiar }: Props) {
  const [eligiendo, setEligiendo] = useState(false);
  const revisores = trabajo.asignaciones.filter((a) => a.rol === 'revisor');
  const habilitado = ESTADOS_CON_REVISORES.includes(trabajo.estado);

  return (
    <div className="col-md-12 col-xl-6">
      <div className="d-flex align-items-center justify-content-between gap-2 mb-1">
        <span className="text-muted small">Revisores de la sustentación</span>
        {esDirector && habilitado && trabajo.area && (
          <button className="btn btn-link btn-sm p-0" onClick={() => setEligiendo(true)}>
            <i className="ph ph-users-three me-1" />{revisores.length ? 'Cambiar' : 'Ver candidatos'}
          </button>
        )}
      </div>
      {revisores.length > 0 ? (
        <div className="d-flex flex-wrap gap-2">
          {revisores.map((r) => <span key={r.id} className="badge bg-light-primary f-w-500 py-2 px-3">{r.docente_nombre}</span>)}
        </div>
      ) : (
        <p className="text-muted small mb-0">
          {!trabajo.area ? 'Asigne primero el área de conocimiento del trabajo.'
            : habilitado ? (esDirector ? 'Revise la propuesta automática y confírmela.' : 'El director está por asignarlos.')
            : 'Se asignan cuando el tutor aprueba la versión final.'}
        </p>
      )}
      {eligiendo && <ElegirRevisores trabajo={trabajo} alCerrar={() => setEligiendo(false)} alGuardar={() => { setEligiendo(false); alCambiar(); }} />}
    </div>
  );
}

function ElegirRevisores({ trabajo, alCerrar, alGuardar }: { trabajo: Trabajo; alCerrar: () => void; alGuardar: () => void }) {
  const avisar = useAvisos();
  const [propuesta, setPropuesta] = useState<PropuestaRevisores | null>(null);
  const [elegidos, setElegidos] = useState<number[]>([]);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    http.get<PropuestaRevisores>(`/trabajos/${trabajo.id}/revisores/candidatos`)
      .then((p) => {
        setPropuesta(p);
        const actuales = trabajo.asignaciones.filter((a) => a.rol === 'revisor').map((a) => a.docente_id);
        setElegidos(actuales.length ? actuales : p.candidatos.filter((c) => c.propuesto).map((c) => c.docente_id));
      })
      .catch((e) => setError(textoDeError(e)));
  }, [trabajo]);

  if (!propuesta) {
    return (
      <Modal titulo="Revisores del trabajo" alCerrar={alCerrar}>
        {error ? <div className="alert alert-danger mb-0">{error}</div> : <p className="text-muted mb-0"><span className="spinner-border spinner-border-sm me-2" />Buscando docentes afines al área</p>}
      </Modal>
    );
  }

  const requeridos = propuesta.requeridos;
  const sugeridos = propuesta.candidatos.filter((c) => c.propuesto).map((c) => c.docente_id);
  const cambiaPropuesta = elegidos.length !== sugeridos.length || elegidos.some((id) => !sugeridos.includes(id));
  const completo = elegidos.length === requeridos;

  const alternar = (id: number) =>
    setElegidos((lista) => (lista.includes(id) ? lista.filter((x) => x !== id) : lista.length < requeridos ? [...lista, id] : lista));

  const confirmar = async (e: FormEvent) => {
    e.preventDefault();
    setGuardando(true);
    try {
      await http.post(`/trabajos/${trabajo.id}/revisores`, { docentes: elegidos, motivo: cambiaPropuesta ? motivo.trim() : undefined });
      avisar('Revisores asignados, se les avisó por notificación');
      alGuardar();
    } catch (err) {
      setError(textoDeError(err));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal titulo="Elegir revisores" ancho alCerrar={alCerrar}>
      <form className="d-grid gap-3" onSubmit={confirmar}>
        <p className="mb-0">
          El sistema pone primero a quienes dictan este periodo materias del área del trabajo, luego a quienes tienen títulos en ella,
          y entre ellos a quienes tienen menos tesis a cargo.
          Los <strong>{requeridos} primeros</strong> ya vienen marcados; puede aceptar o elegir otros.
        </p>
        {propuesta.aviso && <div className="alert alert-warning py-2 mb-0"><i className="ph ph-warning me-1" />{propuesta.aviso}</div>}
        <div className="list-group candidatos">
          {propuesta.candidatos.length === 0 && <p className="text-muted mb-0">No hay docentes disponibles en la carrera.</p>}
          {propuesta.candidatos.map((c) => (
            <TarjetaCandidato key={c.docente_id} c={c} marcado={elegidos.includes(c.docente_id)}
              bloqueado={!elegidos.includes(c.docente_id) && completo} alAlternar={() => alternar(c.docente_id)} />
          ))}
        </div>
        {cambiaPropuesta && completo && (
          <div>
            <label className="form-label" htmlFor="r-motivo">¿Por qué cambia la propuesta? <span className="text-muted">(queda en la auditoría)</span></label>
            <textarea id="r-motivo" className="form-control" rows={2} maxLength={500} required value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          </div>
        )}
        {error && <div className="alert alert-danger py-2 mb-0">{error}</div>}
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
          <small className="text-muted">{elegidos.length} de {requeridos} elegidos</small>
          <div className="d-flex gap-2">
            <button type="button" className="btn btn-light-secondary" onClick={alCerrar}>Cancelar</button>
            <button className="btn btn-primary" disabled={!completo || guardando || (cambiaPropuesta && !motivo.trim())}>
              {cambiaPropuesta ? 'Asignar a los elegidos' : 'Aceptar propuesta'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

type PropsTarjeta = { c: Candidato; marcado: boolean; bloqueado: boolean; alAlternar: () => void };

function TarjetaCandidato({ c, marcado, bloqueado, alAlternar }: PropsTarjeta) {
  return (
    <label className={`list-group-item d-flex gap-3 ${marcado ? 'active-suave' : ''} ${bloqueado ? 'opacity-75' : ''}`}>
      <input className="form-check-input mt-1 flex-shrink-0" type="checkbox" checked={marcado} disabled={bloqueado} onChange={alAlternar} />
      <span className="flex-grow-1 min-w-0">
        <span className="d-flex flex-wrap align-items-center gap-2">
          <span className="f-w-600">{c.nombre}</span>
          {c.propuesto && <span className="badge bg-primary"><i className="ph ph-sparkle me-1" />Propuesto</span>}
          <span className={`badge ${COLOR_AFINIDAD[c.prioridad]}`}>{c.afinidad}</span>
        </span>
        {c.materias.length > 0 && (
          <span className="d-block small mt-1"><i className="ph ph-chalkboard me-1 text-success" />Dicta {c.materias.map((m) => `${m.nombre} (PAO ${m.pao})`).join(', ')}</span>
        )}
        {c.titulos.length > 0 && (
          <span className="d-block small text-muted mt-1">{c.titulos.map((t) => t.titulo).join(' · ')}</span>
        )}
        <span className="d-flex flex-wrap gap-1 mt-1">
          {c.areas.map((a) => <span key={a.area} className="badge bg-light-secondary">{a.nombre}{a.prioridad === 1 ? ' (principal)' : ''}</span>)}
        </span>
      </span>
      <span className="text-end flex-shrink-0 small">
        <span className="d-block"><span className="f-w-600">{c.carga}</span> <span className="text-muted">en revisión</span></span>
        <span className="d-block"><span className="f-w-600">{c.estudiantes_uic}</span> <span className="text-muted">tutorías UIC</span></span>
      </span>
    </label>
  );
}
