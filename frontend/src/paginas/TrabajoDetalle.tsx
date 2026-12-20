import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { http, textoDeError, type Usuario } from '../api/http';
import { nombreArea, useAreas } from '../api/areas';
import { ESTADOS, ROLES } from '../api/textos';
import type { Persona, Trabajo } from '../api/tipos';
import { useAvisos } from '../componentes/Avisos';
import { Estado } from '../componentes/Estado';
import { Modal } from '../componentes/Modal';
import { PanelRevisores } from '../componentes/PanelRevisores';
import { Calificacion } from './Calificacion';
import { Historial } from './Historial';
import { Revision } from './Revision';
import { Versiones } from './Versiones';

type Pestana = 'versiones' | 'revision' | 'calificacion' | 'historial';

const PESTANAS: [Pestana, string, string][] = [
  ['versiones', 'Versiones', 'ph-files'],
  ['revision', 'Revisión y observaciones', 'ph-chat-centered-text'],
  ['calificacion', 'Calificación', 'ph-exam'],
  ['historial', 'Historial', 'ph-clock-counter-clockwise'],
];

export function TrabajoDetalle({ id, usuario }: { id: number; usuario: Usuario }) {
  const avisar = useAvisos();
  const [trabajo, setTrabajo] = useState<Trabajo | null>(null);
  const [error, setError] = useState('');
  const [pestana, setPestana] = useState<Pestana>('versiones');
  const [docentes, setDocentes] = useState<Persona[]>([]);
  const [transicion, setTransicion] = useState<string | null>(null);
  const [motivo, setMotivo] = useState('');
  const areas = useAreas();

  const cargar = useCallback(() => {
    http.get<Trabajo>(`/trabajos/${id}`).then(setTrabajo).catch((e) => setError(textoDeError(e)));
  }, [id]);

  useEffect(() => {
    cargar();
    if (usuario.roles.includes('director_carrera')) http.get<Persona[]>('/usuarios?tipo=docente').then(setDocentes).catch(() => {});
  }, [cargar, usuario.roles]);

  if (error) return <p className="text-danger mb-0">{error}</p>;
  if (!trabajo) return <p className="text-muted">Cargando</p>;

  const esDirector = trabajo.mis_roles.includes('director_carrera');
  // Con el acta cerrada el equipo y el área quedan fijos; el servidor también lo impide
  const equipoEditable = esDirector && !['calificado', 'expediente_enviado', 'publicado'].includes(trabajo.estado);

  const cambiarEstado = async (e: FormEvent) => {
    e.preventDefault();
    const hacia = transicion!;
    try {
      await http.post(`/trabajos/${id}/transiciones`, { hacia, motivo: motivo.trim() || undefined });
      avisar(`El trabajo pasó a ${ESTADOS[hacia]}`);
      setTransicion(null);
      setMotivo('');
      cargar();
    } catch (err) {
      avisar(textoDeError(err), 'error');
    }
  };

  const asignar = async (rol: string, docenteId: number) => {
    try {
      await http.post(`/trabajos/${id}/asignaciones`, { rol, docente_id: docenteId });
      avisar(`${ROLES[rol]} asignado`);
      cargar();
    } catch (e) {
      avisar(textoDeError(e), 'error');
    }
  };

  const cambiarArea = async (area: string) => {
    try {
      await http.put(`/trabajos/${id}/area`, { area });
      avisar(`Área cambiada a ${nombreArea(areas, area)}`);
      cargar();
    } catch (e) {
      avisar(textoDeError(e), 'error');
    }
  };

  return (
    <>
      <div className="card">
        <div className="card-header d-flex flex-wrap align-items-start justify-content-between gap-3">
          <div className="min-w-0">
            <a href="/trabajos" className="small text-muted d-inline-flex align-items-center mb-2"><i className="ph ph-arrow-left me-1" />Volver a trabajos</a>
            <h4 className="mb-1">{trabajo.titulo}</h4>
            <div className="d-flex flex-wrap align-items-center gap-2">
              <Estado valor={trabajo.estado} />
              <small className="text-muted">Trabajo #{trabajo.id} · {trabajo.periodo}{trabajo.nrc ? ` · NRC ${trabajo.nrc}` : ''}</small>
            </div>
          </div>
          {trabajo.siguientes_estados.length > 0 && (
            <div className="d-flex flex-wrap gap-2">
              {trabajo.siguientes_estados.map((e) => (
                <button key={e} className="btn btn-primary btn-sm" onClick={() => setTransicion(e)}><i className="ph ph-arrow-right me-1" />Pasar a {ESTADOS[e]}</button>
              ))}
            </div>
          )}
        </div>
        <div className="card-body">
          <div className="row g-4">
            <div className="col-md-6 col-xl-4">
              <p className="text-muted small mb-1">Estudiantes</p>
              {trabajo.estudiantes.map((e) => <p key={e.id} className="mb-0 f-w-500">{e.nombre}</p>)}
            </div>
            {['tutor', 'oponente'].map((rol) => {
              const actual = trabajo.asignaciones.find((a) => a.rol === rol);
              return (
                <div key={rol} className="col-md-6 col-xl-4">
                  <label className="text-muted small mb-1 d-block" htmlFor={`asignar-${rol}`}>{ROLES[rol]}</label>
                  {equipoEditable ? (
                    <select id={`asignar-${rol}`} className="form-select form-select-sm" value={actual?.docente_id ?? ''} onChange={(e) => e.target.value && asignar(rol, Number(e.target.value))}>
                      <option value="">Sin asignar</option>
                      {docentes.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
                    </select>
                  ) : <p className={`mb-0 ${actual ? 'f-w-500' : 'text-muted'}`}>{actual?.docente_nombre ?? 'Sin asignar'}</p>}
                </div>
              );
            })}
            <div className="col-md-12 col-xl-6">
              <label className="text-muted small mb-1 d-block" htmlFor="area-trabajo">Área de conocimiento</label>
              {equipoEditable ? (
                <select id="area-trabajo" className="form-select form-select-sm" value={trabajo.area ?? ''} onChange={(e) => e.target.value && cambiarArea(e.target.value)}>
                  {!trabajo.area && <option value="">Sin área</option>}
                  {areas.map((a) => <option key={a.codigo} value={a.codigo}>{a.nombre}</option>)}
                </select>
              ) : <p className={`mb-0 ${trabajo.area ? 'f-w-500' : 'text-muted'}`}>{trabajo.area ? nombreArea(areas, trabajo.area) : 'Sin área'}</p>}
            </div>
            <PanelRevisores trabajo={trabajo} esDirector={equipoEditable} alCambiar={cargar} />
          </div>
          <div className="mt-3 d-flex flex-wrap align-items-center gap-2">
            <small className="text-muted">Su rol en este trabajo:</small>
            {trabajo.mis_roles.map((r) => <span key={r} className="badge bg-light-primary">{ROLES[r] ?? r}</span>)}
          </div>
        </div>
      </div>

      <ul className="nav nav-tabs pestanas-trabajo mb-4" role="tablist">
        {PESTANAS.map(([clave, titulo, icono]) => (
          <li key={clave} className="nav-item" role="presentation">
            <button role="tab" aria-selected={pestana === clave} className={`nav-link ${pestana === clave ? 'active' : ''}`} onClick={() => setPestana(clave)}>
              <i className={`ph ${icono} me-2`} />{titulo}
            </button>
          </li>
        ))}
      </ul>
      {pestana === 'versiones' && <Versiones trabajo={trabajo} alCambiar={cargar} />}
      {pestana === 'revision' && <Revision trabajo={trabajo} usuario={usuario} alCambiar={cargar} />}
      {pestana === 'calificacion' && <Calificacion trabajo={trabajo} usuario={usuario} alCambiar={cargar} />}
      {pestana === 'historial' && <Historial trabajo={trabajo} />}
      {transicion && (
        <Modal titulo={`Pasar a ${ESTADOS[transicion]}`} alCerrar={() => setTransicion(null)}>
          <form className="d-grid gap-3" onSubmit={cambiarEstado}>
            <p className="mb-0">El trabajo pasará de <strong>{ESTADOS[trabajo.estado]}</strong> a <strong>{ESTADOS[transicion]}</strong> y se avisará a los participantes.</p>
            <div>
              <label className="form-label" htmlFor="motivo">Motivo <span className="text-muted">(opcional, queda en el historial)</span></label>
              <textarea id="motivo" className="form-control" rows={3} maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
            </div>
            <div className="d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-light-secondary" onClick={() => setTransicion(null)}>Cancelar</button>
              <button className="btn btn-primary">Confirmar cambio</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
