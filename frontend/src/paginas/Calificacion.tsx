import { useEffect, useState, type FormEvent } from 'react';
import { http, textoDeError, type Usuario } from '../api/http';
import type { Componente, Trabajo, VistaCalificacion } from '../api/tipos';
import { useAvisos } from '../componentes/Avisos';

const nota = (n: number | null | undefined) => (n === null || n === undefined ? '—' : n.toFixed(2).replace('.', ','));
const redondear = (n: number) => Math.round(n * 100) / 100;
// "Kevin Jair Chuquitarco Velasco" → "Kevin Chuquitarco": cabe en el encabezado de una columna
const nombreCorto = (nombre: string) => {
  const partes = nombre.split(' ').filter(Boolean);
  return partes.length >= 4 ? `${partes[0]} ${partes[2]}` : partes.slice(0, 2).join(' ');
};

type Props = { trabajo: Trabajo; usuario: Usuario; alCambiar: () => void };

// Rúbrica UIC en una sola vista: resumen arriba y las dos rúbricas lado a lado, donde cada docente califica en su columna
export function Calificacion({ trabajo, usuario, alCambiar }: Props) {
  const [vista, setVista] = useState<VistaCalificacion | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    http.get<VistaCalificacion>(`/trabajos/${trabajo.id}/calificacion`).then(setVista).catch((e) => setError(textoDeError(e)));
  }, [trabajo]);

  if (error) return <div className="alert alert-danger">{error}</div>;
  if (!vista) return <p className="text-muted"><span className="spinner-border spinner-border-sm me-2" />Cargando la calificación</p>;

  const actualizar = (nueva: VistaCalificacion) => { setVista(nueva); alCambiar(); };
  return (
    <div className="d-grid gap-3">
      <Resumen vista={vista} trabajo={trabajo} />
      <div className="row g-3">
        {(['escrito', 'oral'] as Componente[]).map((c) => (
          <div key={c} className="col-xl-6">
            <Rubrica componente={c} vista={vista} trabajo={trabajo} usuario={usuario} alGuardar={actualizar} />
          </div>
        ))}
      </div>
    </div>
  );
}

function Resumen({ vista, trabajo }: { vista: VistaCalificacion; trabajo: Trabajo }) {
  const { resumen, rubrica, pendientes, cerrada } = vista;
  const esEstudiante = trabajo.mis_roles.includes('estudiante');
  const esDirector = trabajo.mis_roles.includes('director_carrera');
  const estadoFinal = resumen.aprobado === true ? 'aprobado' : resumen.aprobado === false ? 'reprobado' : null;

  const mensaje = cerrada
    ? 'Acta cerrada: las notas ya no cambian.'
    : esEstudiante ? 'Tu nota aparecerá cuando califiquen el tutor y los revisores y el director cierre el acta.'
    : esDirector && resumen.completa ? 'Ya están las tres notas: cierre el acta con el botón "Calificado".'
    : esDirector ? `Falta${pendientes.escrito ? ' la nota del tutor' : ''}${pendientes.escrito && pendientes.revisores ? ' y' : ''}${pendientes.revisores ? ` la nota de ${pendientes.revisores} revisor${pendientes.revisores > 1 ? 'es' : ''}` : ''}.`
    : 'Cada docente ve su propia nota hasta que el director cierra el acta.';

  return (
    <div className="card mb-0">
      <div className="card-body py-3 d-flex flex-wrap align-items-center gap-4">
        <Cifra titulo={`Escrito · ${rubrica.escrito.ponderacion * 100} %`} valor={resumen.escrito} pie="Tutor" />
        <span className="text-muted fs-5" aria-hidden="true">+</span>
        <Cifra titulo={`Oral · ${rubrica.oral.ponderacion * 100} %`} valor={resumen.oral} pie={`Revisores ${resumen.revisores_calificados} de 2`} />
        <span className="text-muted fs-5" aria-hidden="true">=</span>
        <div className={`nota-final ${estadoFinal ?? ''}`}>
          <small className="d-block">Nota final</small>
          <span className="cifra">{nota(resumen.final)}</span> <small>/ 20</small>
          <small className="d-block">{estadoFinal === 'aprobado' ? 'Aprobado' : estadoFinal === 'reprobado' ? 'Reprobado · mínimo 14' : 'Se aprueba con 14'}</small>
        </div>
        <p className="text-muted small mb-0 flex-grow-1 text-xl-end" style={{ minWidth: 220 }}>
          <i className={`ph ${cerrada ? 'ph-lock-simple' : 'ph-info'} me-1`} />{mensaje}
        </p>
      </div>
    </div>
  );
}

function Cifra({ titulo, valor, pie }: { titulo: string; valor: number | null; pie: string }) {
  return (
    <div>
      <small className="text-muted d-block">{titulo}</small>
      <span className="cifra">{nota(valor)}</span> <small className="text-muted">/ 20</small>
      <small className="text-muted d-block">{pie}</small>
    </div>
  );
}

type PropsRubrica = { componente: Componente; vista: VistaCalificacion; trabajo: Trabajo; usuario: Usuario; alGuardar: (v: VistaCalificacion) => void };

function Rubrica({ componente, vista, trabajo, usuario, alGuardar }: PropsRubrica) {
  const avisar = useAvisos();
  const rubrica = vista.rubrica[componente];
  const editable = vista.componente_propio === componente && vista.puede_calificar && !vista.cerrada;
  const registros = vista.calificaciones.filter((c) => c.componente === componente);
  const propia = registros.find((c) => c.docente_id === usuario.id);
  const otros = registros.filter((c) => c.docente_id !== usuario.id || !editable);

  const [valores, setValores] = useState<Record<string, string>>({});
  const [observacion, setObservacion] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  // Al llegar la nota guardada se cargan sus valores para poder corregirla
  useEffect(() => {
    setValores(Object.fromEntries(rubrica.criterios.map((c) => [c.clave, propia ? String(propia.puntajes[c.clave] ?? '') : ''])));
    setObservacion(propia?.observacion ?? '');
  }, [propia, rubrica]);

  const numeros = rubrica.criterios.map((c) => Number(valores[c.clave]));
  const completos = rubrica.criterios.every((c, i) => valores[c.clave] !== '' && valores[c.clave] !== undefined && numeros[i]! >= 0 && numeros[i]! <= c.maximo);
  const calculada = completos
    ? redondear(componente === 'escrito' ? rubrica.criterios.reduce((s, c, i) => s + numeros[i]! * (c.peso ?? 0), 0) : numeros.reduce((s, n) => s + n, 0))
    : null;
  const promedio = componente === 'oral' && registros.length > 1 ? redondear(registros.reduce((s, r) => s + r.nota, 0) / registros.length) : null;

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    setGuardando(true);
    setError('');
    try {
      const puntajes = Object.fromEntries(rubrica.criterios.map((c) => [c.clave, Number(valores[c.clave])]));
      const nueva = await http.put<VistaCalificacion>(`/trabajos/${trabajo.id}/calificacion/${componente}`, { puntajes, observacion: observacion.trim() || undefined });
      avisar(propia ? 'Calificación corregida' : 'Calificación registrada');
      alGuardar(nueva);
    } catch (err) {
      setError(textoDeError(err));
    } finally {
      setGuardando(false);
    }
  };

  const quien = componente === 'escrito' ? 'el tutor' : 'los revisores';
  const ayuda = componente === 'escrito' ? 'Cada criterio sobre 20, pesa 25 %' : 'Cada aspecto sobre 4; la suma es la nota sobre 20';
  const sinNada = !editable && registros.length === 0;

  return (
    <form className="card mb-0 h-100" onSubmit={guardar}>
      <div className="card-header py-3">
        <div className="d-flex align-items-center justify-content-between gap-2">
          <h6 className="mb-0">{rubrica.nombre} <span className="text-muted f-w-400">· {rubrica.ponderacion * 100} %</span></h6>
          {editable && <span className="badge bg-light-primary">Le toca calificar</span>}
        </div>
        <small className="text-muted">Califica {quien}. {ayuda}.</small>
      </div>
      <div className="card-body py-2">
        {sinNada ? (
          <p className="text-muted small text-center py-4 mb-0">
            {vista.cerrada || trabajo.mis_roles.includes('director_carrera') ? `Todavía no califica ${quien}.` : 'Las notas se muestran cuando el director cierra el acta.'}
          </p>
        ) : (
          <div className="table-responsive">
            <table className="table table-sm align-middle mb-0 tabla-rubrica">
              <thead>
                <tr>
                  <th>{componente === 'escrito' ? 'Criterio' : 'Aspecto'}</th>
                  {otros.map((r) => <th key={r.docente_id} className="text-center" title={r.docente_nombre}>{nombreCorto(r.docente_nombre)}</th>)}
                  {editable && <th className="text-center">Su nota</th>}
                  {promedio !== null && <th className="text-center">Promedio</th>}
                </tr>
              </thead>
              <tbody>
                {rubrica.criterios.map((c) => (
                  <tr key={c.clave}>
                    <td className="small"><label htmlFor={editable ? `${componente}-${c.clave}` : undefined} className="mb-0">{c.nombre}</label></td>
                    {otros.map((r) => <td key={r.docente_id} className="text-center small">{nota(r.puntajes[c.clave])}</td>)}
                    {editable && (
                      <td className="celda-nota">
                        <input id={`${componente}-${c.clave}`} type="number" className="form-control form-control-sm text-center" required min={0} max={c.maximo} step={0.01}
                          inputMode="decimal" placeholder={`/ ${c.maximo}`} aria-label={`${c.nombre}, sobre ${c.maximo}`}
                          value={valores[c.clave] ?? ''} onChange={(e) => setValores({ ...valores, [c.clave]: e.target.value })} />
                      </td>
                    )}
                    {promedio !== null && <td />}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th className="small">Nota sobre 20</th>
                  {otros.map((r) => <th key={r.docente_id} className="text-center">{nota(r.nota)}</th>)}
                  {editable && <th className="text-center">{nota(calculada)}</th>}
                  {promedio !== null && <th className="text-center text-primary">{nota(promedio)}</th>}
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        {otros.filter((r) => r.observacion).map((r) => (
          <p key={r.docente_id} className="small text-muted mt-2 mb-0"><i className="ph ph-chat-text me-1" />{nombreCorto(r.docente_nombre)}: {r.observacion}</p>
        ))}
      </div>
      {editable && (
        <div className="card-footer py-2 d-flex flex-wrap gap-2 align-items-center">
          <input className="form-control form-control-sm flex-grow-1" style={{ minWidth: 180, width: 'auto' }} maxLength={1000} placeholder="Observación (opcional)"
            aria-label="Observación" value={observacion} onChange={(e) => setObservacion(e.target.value)} />
          <button className="btn btn-primary btn-sm" disabled={!completos || guardando}>{propia ? 'Guardar corrección' : 'Registrar nota'}</button>
          {error && <small className="text-danger w-100">{error}</small>}
        </div>
      )}
    </form>
  );
}
