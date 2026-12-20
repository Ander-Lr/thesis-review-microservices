import { useEffect, useState, type FormEvent } from 'react';
import { http, textoDeError, type Usuario } from '../api/http';
import type { Calificacion as Registro, Componente, Trabajo, VistaCalificacion } from '../api/tipos';
import { useAvisos } from '../componentes/Avisos';

const nota = (n: number | null) => (n === null ? '—' : n.toFixed(2).replace('.', ','));

type Props = { trabajo: Trabajo; usuario: Usuario; alCambiar: () => void };

// Rúbrica UIC: el tutor califica el trabajo escrito (60 %) y cada revisor la exposición oral (40 %)
export function Calificacion({ trabajo, usuario, alCambiar }: Props) {
  const [vista, setVista] = useState<VistaCalificacion | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    http.get<VistaCalificacion>(`/trabajos/${trabajo.id}/calificacion`).then(setVista).catch((e) => setError(textoDeError(e)));
  }, [trabajo]);

  if (error) return <div className="alert alert-danger">{error}</div>;
  if (!vista) return <p className="text-muted"><span className="spinner-border spinner-border-sm me-2" />Cargando la calificación</p>;

  const esEstudiante = trabajo.mis_roles.includes('estudiante');
  const esDirector = trabajo.mis_roles.includes('director_carrera');
  const propia = vista.calificaciones.find((c) => c.componente === vista.componente_propio && c.docente_id === usuario.id);

  return (
    <div className="d-grid gap-4">
      <Resumen vista={vista} />

      {esEstudiante && !vista.cerrada && (
        <div className="alert alert-info mb-0">
          <i className="ph ph-info me-2" />Tu nota aparecerá aquí cuando el tutor y los revisores califiquen y el director cierre el acta.
        </div>
      )}

      {esDirector && !vista.cerrada && <Avance vista={vista} estado={trabajo.estado} />}

      {vista.componente_propio && !vista.cerrada && (vista.puede_calificar ? (
        <FormularioRubrica trabajo={trabajo} vista={vista} componente={vista.componente_propio} propia={propia}
          alGuardar={(v) => { setVista(v); alCambiar(); }} />
      ) : (
        <div className="alert alert-secondary mb-0">
          <i className="ph ph-hourglass me-2" />
          {vista.componente_propio === 'escrito'
            ? 'Podrá calificar el trabajo escrito cuando apruebe la versión final.'
            : 'Podrá calificar la exposición oral cuando el director programe la sustentación.'}
        </div>
      ))}

      {vista.calificaciones.length > 0 && <Detalle vista={vista} />}
    </div>
  );
}

function Resumen({ vista }: { vista: VistaCalificacion }) {
  const { resumen, rubrica } = vista;
  const tarjetas = [
    { titulo: `${rubrica.escrito.nombre} · ${rubrica.escrito.ponderacion * 100} %`, valor: resumen.escrito, pie: 'Califica el tutor', icono: 'ph-file-text' },
    { titulo: `${rubrica.oral.nombre} · ${rubrica.oral.ponderacion * 100} %`, valor: resumen.oral, pie: `Promedio de los revisores (${resumen.revisores_calificados} de 2)`, icono: 'ph-presentation-chart' },
  ];
  return (
    <div className="row g-3">
      {tarjetas.map((t) => (
        <div key={t.titulo} className="col-md-4">
          <div className="card mb-0 h-100"><div className="card-body">
            <div className="d-flex align-items-center gap-2 mb-2"><i className={`ph ${t.icono} text-primary`} /><span className="text-muted small">{t.titulo}</span></div>
            <h3 className="mb-1">{nota(t.valor)} <small className="text-muted f-w-400 fs-6">/ 20</small></h3>
            <small className="text-muted">{t.pie}</small>
          </div></div>
        </div>
      ))}
      <div className="col-md-4">
        <div className={`card mb-0 h-100 ${resumen.aprobado === true ? 'bg-success text-white' : resumen.aprobado === false ? 'bg-danger text-white' : ''}`}><div className="card-body">
          <div className="d-flex align-items-center gap-2 mb-2"><i className="ph ph-medal" /><span className={`small ${resumen.final !== null ? '' : 'text-muted'}`}>Nota final</span></div>
          <h3 className={`mb-1 ${resumen.final !== null ? 'text-white' : ''}`}>{nota(resumen.final)} <small className="f-w-400 fs-6 opacity-75">/ 20</small></h3>
          <small className={resumen.final !== null ? 'opacity-75' : 'text-muted'}>
            {resumen.aprobado === null ? '60 % escrito + 40 % oral · se aprueba con 14'
              : `${resumen.aprobado ? 'Aprobado' : 'Reprobado: se necesita 14 sobre 20'} · ${vista.cerrada ? 'acta cerrada' : 'lista para cerrar el acta'}`}
          </small>
        </div></div>
      </div>
    </div>
  );
}

function Avance({ vista, estado }: { vista: VistaCalificacion; estado: string }) {
  const { pendientes, resumen } = vista;
  const pasos = [
    { hecho: !pendientes.escrito, texto: 'El tutor calificó el trabajo escrito' },
    { hecho: resumen.revisores_calificados === 2, texto: `Los revisores calificaron la exposición oral (${resumen.revisores_calificados} de 2)` },
  ];
  return (
    <div className="card mb-0"><div className="card-body">
      <h6 className="mb-3">Avance de la calificación</h6>
      <ul className="list-unstyled d-grid gap-2 mb-3">
        {pasos.map((p) => (
          <li key={p.texto} className="d-flex align-items-center gap-2">
            <i className={`ph ${p.hecho ? 'ph-check-circle text-success' : 'ph-circle text-muted'} f-18`} />{p.texto}
          </li>
        ))}
      </ul>
      <small className="text-muted">
        {resumen.completa
          ? 'Ya están todas las notas. Cierre el acta con el botón "Calificado" de arriba; desde ahí el estudiante verá su nota.'
          : estado === 'sustentacion_programada' ? 'Cuando estén todas las notas podrá cerrar el acta.' : 'Los revisores califican cuando la sustentación está programada.'}
      </small>
    </div></div>
  );
}

type PropsFormulario = { trabajo: Trabajo; vista: VistaCalificacion; componente: Componente; propia?: Registro; alGuardar: (v: VistaCalificacion) => void };

function FormularioRubrica({ trabajo, vista, componente, propia, alGuardar }: PropsFormulario) {
  const avisar = useAvisos();
  const rubrica = vista.rubrica[componente];
  const [valores, setValores] = useState<Record<string, string>>(
    Object.fromEntries(rubrica.criterios.map((c) => [c.clave, propia ? String(propia.puntajes[c.clave] ?? '') : ''])),
  );
  const [observacion, setObservacion] = useState(propia?.observacion ?? '');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  const numeros = rubrica.criterios.map((c) => Number(valores[c.clave]));
  const completos = rubrica.criterios.every((c, i) => valores[c.clave] !== '' && numeros[i]! >= 0 && numeros[i]! <= c.maximo);
  const calculada = completos
    ? componente === 'escrito'
      ? rubrica.criterios.reduce((s, c, i) => s + numeros[i]! * (c.peso ?? 0), 0)
      : numeros.reduce((s, n) => s + n, 0)
    : null;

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

  return (
    <div className="card mb-0">
      <div className="card-header">
        <h5 className="mb-1">{componente === 'escrito' ? 'Calificar el trabajo escrito' : 'Calificar la exposición oral'}</h5>
        <small className="text-muted">
          {componente === 'escrito'
            ? 'Califique cada criterio sobre 20; cada uno pesa 25 % y el escrito vale el 60 % de la nota final.'
            : 'Califique cada aspecto sobre 4; la suma da su nota sobre 20. La exposición vale el 40 % de la nota final y se promedia con el otro revisor.'}
          {propia && ' Puede corregirla hasta que el director cierre el acta.'}
        </small>
      </div>
      <form className="card-body d-grid gap-3" onSubmit={guardar}>
        <div className="table-responsive">
          <table className="table align-middle mb-0">
            <thead><tr><th>{componente === 'escrito' ? 'Criterio' : 'Aspecto'}</th>{componente === 'escrito' && <th className="text-center">Peso</th>}<th style={{ width: 160 }}>Calificación</th></tr></thead>
            <tbody>
              {rubrica.criterios.map((c) => (
                <tr key={c.clave}>
                  <td><label htmlFor={`c-${c.clave}`} className="mb-0">{c.nombre}</label></td>
                  {componente === 'escrito' && <td className="text-center text-muted">{(c.peso ?? 0) * 100} %</td>}
                  <td>
                    <div className="input-group input-group-sm">
                      <input id={`c-${c.clave}`} type="number" className="form-control" required min={0} max={c.maximo} step={0.01} inputMode="decimal"
                        value={valores[c.clave]} onChange={(e) => setValores({ ...valores, [c.clave]: e.target.value })} />
                      <span className="input-group-text">/ {c.maximo}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr><th colSpan={componente === 'escrito' ? 2 : 1} className="text-end">Su nota</th><th>{nota(calculada === null ? null : Math.round(calculada * 100) / 100)} / 20</th></tr>
            </tfoot>
          </table>
        </div>
        <div>
          <label className="form-label" htmlFor="c-observacion">Observación <span className="text-muted">(opcional)</span></label>
          <textarea id="c-observacion" className="form-control" rows={2} maxLength={1000} value={observacion} onChange={(e) => setObservacion(e.target.value)} />
        </div>
        {error && <div className="alert alert-danger py-2 mb-0">{error}</div>}
        <div className="d-flex justify-content-end">
          <button className="btn btn-primary" disabled={!completos || guardando}>{propia ? 'Guardar corrección' : 'Registrar calificación'}</button>
        </div>
      </form>
    </div>
  );
}

function Detalle({ vista }: { vista: VistaCalificacion }) {
  return (
    <div className="card mb-0">
      <div className="card-header"><h5 className="mb-0">Detalle por criterio</h5></div>
      <div className="card-body d-grid gap-4">
        {vista.calificaciones.map((c) => {
          const rubrica = vista.rubrica[c.componente];
          return (
            <div key={`${c.componente}-${c.docente_id}`}>
              <div className="d-flex flex-wrap justify-content-between gap-2 mb-2">
                <span><span className="f-w-600">{rubrica.nombre}</span> · <span className="text-muted">{c.docente_nombre}</span></span>
                <span className="badge bg-light-primary f-w-600">{nota(c.nota)} / 20</span>
              </div>
              <ul className="list-group list-group-flush">
                {rubrica.criterios.map((k) => (
                  <li key={k.clave} className="list-group-item d-flex justify-content-between px-0 py-2">
                    <span className="small">{k.nombre}</span><span className="small f-w-500">{nota(c.puntajes[k.clave] ?? null)} / {k.maximo}</span>
                  </li>
                ))}
              </ul>
              {c.observacion && <p className="small text-muted mt-2 mb-0"><i className="ph ph-chat-text me-1" />{c.observacion}</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
