import { useCallback, useEffect, useState } from 'react';
import { http, textoDeError, type Usuario } from '../api/http';
import { ESTADOS, ROLES } from '../api/textos';
import type { Persona, Trabajo } from '../api/tipos';
import { useAvisos } from '../componentes/Avisos';
import { Estado } from '../componentes/Estado';
import { Historial } from './Historial';
import { Revision } from './Revision';
import { Versiones } from './Versiones';

type Pestana = 'versiones' | 'revision' | 'historial';

export function TrabajoDetalle({ id, usuario }: { id: number; usuario: Usuario }) {
  const avisar = useAvisos();
  const [trabajo, setTrabajo] = useState<Trabajo | null>(null);
  const [error, setError] = useState('');
  const [pestana, setPestana] = useState<Pestana>('versiones');
  const [docentes, setDocentes] = useState<Persona[]>([]);

  const cargar = useCallback(() => {
    http.get<Trabajo>(`/trabajos/${id}`).then(setTrabajo).catch((e) => setError(textoDeError(e)));
  }, [id]);

  useEffect(() => {
    cargar();
    if (usuario.roles.includes('director_carrera')) http.get<Persona[]>('/usuarios?tipo=docente').then(setDocentes).catch(() => {});
  }, [cargar, usuario.roles]);

  if (error) return <p className="error">{error}</p>;
  if (!trabajo) return <p className="suave">Cargando</p>;

  const esDirector = trabajo.mis_roles.includes('director_carrera');

  const cambiarEstado = async (hacia: string) => {
    const motivo = window.prompt(`Motivo para pasar a ${ESTADOS[hacia]}`) ?? '';
    try {
      await http.post(`/trabajos/${id}/transiciones`, { hacia, motivo: motivo || undefined });
      avisar(`El trabajo pasó a ${ESTADOS[hacia]}`);
      cargar();
    } catch (e) {
      avisar(textoDeError(e), 'error');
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

  return (
    <div className="pagina">
      <section className="tarjeta">
        <p><a href="#/trabajos">Volver a trabajos</a></p>
        <div className="tarjeta__cabecera">
          <h2>{trabajo.titulo}</h2>
          <Estado valor={trabajo.estado} />
        </div>
        <dl className="datos">
          <div><dt>Estudiantes</dt><dd>{trabajo.estudiantes.map((e) => e.nombre).join(', ')}</dd></div>
          <div><dt>Periodo</dt><dd>{trabajo.periodo}{trabajo.nrc ? ` · NRC ${trabajo.nrc}` : ''}</dd></div>
          {['tutor', 'oponente', 'tribunal'].map((rol) => {
            const actual = trabajo.asignaciones.find((a) => a.rol === rol);
            return (
              <div key={rol}>
                <dt>{ROLES[rol]}</dt>
                <dd>
                  {esDirector ? (
                    <select aria-label={`Asignar ${ROLES[rol]}`} value={actual?.docente_id ?? ''} onChange={(e) => e.target.value && asignar(rol, Number(e.target.value))}>
                      <option value="">Sin asignar</option>
                      {docentes.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
                    </select>
                  ) : (actual?.docente_nombre ?? 'Sin asignar')}
                </dd>
              </div>
            );
          })}
          <div><dt>Mi rol</dt><dd>{trabajo.mis_roles.map((r) => ROLES[r] ?? r).join(', ')}</dd></div>
        </dl>
        {trabajo.siguientes_estados.length > 0 && (
          <div className="acciones">
            {trabajo.siguientes_estados.map((e) => (
              <button key={e} className="boton boton--secundario" onClick={() => cambiarEstado(e)}>Pasar a {ESTADOS[e]}</button>
            ))}
          </div>
        )}
      </section>

      <div className="pestanas" role="tablist">
        {(['versiones', 'revision', 'historial'] as Pestana[]).map((p) => (
          <button key={p} role="tab" aria-selected={pestana === p} className="pestana" onClick={() => setPestana(p)}>
            {p === 'versiones' ? 'Versiones' : p === 'revision' ? 'Revisión' : 'Historial'}
          </button>
        ))}
      </div>
      {pestana === 'versiones' && <Versiones trabajo={trabajo} alCambiar={cargar} />}
      {pestana === 'revision' && <Revision trabajo={trabajo} usuario={usuario} alCambiar={cargar} />}
      {pestana === 'historial' && <Historial trabajo={trabajo} />}
    </div>
  );
}
