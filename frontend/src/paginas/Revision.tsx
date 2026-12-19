import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { http, textoDeError, type Usuario } from '../api/http';
import { COLOR_ESTADO_OBS, COLOR_RESULTADO, COLOR_SEVERIDAD, ESTADOS_OBS, fecha, RESULTADOS, SEVERIDADES, TIPOS_OBS } from '../api/textos';
import type { Dictamen, Observacion, Parrafo, Trabajo, Version } from '../api/tipos';
import { useAvisos } from '../componentes/Avisos';
import { Modal } from '../componentes/Modal';
import { ImagenFigura } from '../componentes/ImagenFigura';
import { Vacio } from '../componentes/Vacio';
import { VisorPdf } from '../componentes/VisorPdf';

// bloque indica si se observa una figura o tabla completa en lugar de un fragmento de texto
type Seleccion = { parrafo: number; texto: string; bloque?: 'figura' | 'tabla' };

export function Revision({ trabajo, usuario, alCambiar }: { trabajo: Trabajo; usuario: Usuario; alCambiar: () => void }) {
  const avisar = useAvisos();
  const [versiones, setVersiones] = useState<Version[]>([]);
  const [versionId, setVersionId] = useState<number | null>(null);
  const [parrafos, setParrafos] = useState<Parrafo[]>([]);
  const [observaciones, setObservaciones] = useState<Observacion[]>([]);
  const [dictamenes, setDictamenes] = useState<Dictamen[]>([]);
  const [seleccion, setSeleccion] = useState<Seleccion | null>(null);
  const [dictaminando, setDictaminando] = useState(false);
  const [informe, setInforme] = useState<Dictamen | null>(null);
  const roles = trabajo.mis_roles;
  const esDocente = roles.includes('tutor') || roles.includes('oponente');
  const version = versiones.find((v) => v.id === versionId);

  const cargar = useCallback(async () => {
    try {
      const lista = (await http.get<Version[]>(`/documentos/trabajos/${trabajo.id}/versiones`)).filter((v) => v.estado_pdf === 'listo');
      setVersiones(lista);
      setVersionId((actual) => actual ?? lista[0]?.id ?? null);
      setObservaciones(await http.get<Observacion[]>(`/revisiones/observaciones?trabajo_id=${trabajo.id}`));
      setDictamenes(await http.get<Dictamen[]>(`/revisiones/dictamenes?trabajo_id=${trabajo.id}`));
    } catch (e) {
      avisar(textoDeError(e), 'error');
    }
  }, [trabajo.id, avisar]);

  useEffect(() => { cargar(); }, [cargar]);
  useEffect(() => {
    if (versionId) http.get<{ parrafos: Parrafo[] }>(`/documentos/versiones/${versionId}/texto`).then((r) => setParrafos(r.parrafos)).catch(() => {});
  }, [versionId]);

  // El docente selecciona texto de un párrafo para anclar la observación
  const alSeleccionar = (indice: number) => {
    if (!esDocente) return;
    const texto = window.getSelection()?.toString().trim() ?? '';
    if (texto.length > 2) setSeleccion({ parrafo: indice, texto: texto.slice(0, 2000) });
  };

  const anclados = new Set(observaciones.filter((o) => o.version_id === versionId && o.ancla.parrafo !== undefined).map((o) => o.ancla.parrafo));

  const accion = async (promesa: Promise<unknown>, mensaje: string) => {
    try {
      await promesa;
      avisar(mensaje);
      cargar();
      alCambiar();
    } catch (e) {
      avisar(textoDeError(e), 'error');
    }
  };


  const puedeDictaminar = (roles.includes('tutor') && trabajo.estado === 'en_revision_tutor') || (roles.includes('oponente') && trabajo.estado === 'revision_oponente');
  const pendientes = observaciones.filter((o) => o.estado === 'abierta' || o.estado === 'reabierta').length;

  return (
    <div className="row">
      <div className="col-xl-7">
        <div className="card">
          <div className="card-header d-flex flex-wrap align-items-center justify-content-between gap-2">
            <div>
              <h5>Texto de la versión</h5>
              <small className="text-muted">{esDocente ? 'Seleccione con el mouse un fragmento para observarlo' : 'Los párrafos resaltados tienen observaciones'}</small>
            </div>
            {versiones.length > 0 && (
              <select className="form-select form-select-sm w-auto" aria-label="Versión" value={versionId ?? ''} onChange={(e) => setVersionId(Number(e.target.value))}>
                {versiones.map((v) => <option key={v.id} value={v.id}>Versión {v.numero}</option>)}
              </select>
            )}
          </div>
          <div className="card-body">
            {versiones.length === 0
              ? <Vacio icono="ph-file-magnifying-glass" titulo="No hay versiones listas para revisar" texto="Cuando el PDF de una versión termine de generarse, su texto aparecerá aquí." />
              : (
                <div className="texto">
                  {parrafos.map((p, i) => {
                    const clase = anclados.has(i) ? 'anclado' : '';
                    // Figuras y tablas se observan completas con un botón, el texto se observa seleccionándolo
                    const observar = esDocente && (
                      <button className="btn btn-light-primary btn-sm observar-bloque" onClick={() => setSeleccion({ parrafo: i, texto: p.texto, bloque: p.figura !== undefined ? 'figura' : 'tabla' })}>
                        <i className="ph ph-chat-centered-text me-1" />Observar
                      </button>
                    );
                    if (p.figura !== undefined) {
                      return (
                        <figure key={i} className={`figura-doc ${clase}`}>
                          {p.disponible && versionId
                            ? <ImagenFigura versionId={versionId} numero={p.figura} alt={p.texto} />
                            : <div className="figura-aviso"><i className="ph ph-image-broken me-2" />Formato {p.formato} no visible aquí; revise el archivo original</div>}
                          <figcaption className={p.leyenda ? '' : 'text-warning'}>{p.texto}</figcaption>
                          {observar}
                        </figure>
                      );
                    }
                    if (p.tabla) {
                      return (
                        <div key={i} className={`tabla-doc ${clase}`}>
                          <div className="table-responsive">
                            <table className="table table-sm table-bordered mb-0">
                              <tbody>{p.tabla.map((fila, f) => <tr key={f}>{fila.map((celda, c) => f === 0 ? <th key={c}>{celda}</th> : <td key={c}>{celda}</td>)}</tr>)}</tbody>
                            </table>
                          </div>
                          {observar}
                        </div>
                      );
                    }
                    if (p.de_figura) return null;
                    if (p.titulo) return <h6 key={i} className="mt-3">{p.texto}</h6>;
                    return <p key={i} className={`${clase} ${p.pie ? 'pie-doc' : ''}`} onMouseUp={() => alSeleccionar(i)}>{p.texto}</p>;
                  })}
                </div>
              )}
          </div>
        </div>
      </div>

      <div className="col-xl-5">
        <div className="card">
          <div className="card-header d-flex flex-wrap align-items-center justify-content-between gap-2">
            <div>
              <h5>Observaciones</h5>
              <small className="text-muted">{observaciones.length === 0 ? 'Sin observaciones' : `${pendientes} pendientes de ${observaciones.length}`}</small>
            </div>
            {esDocente && version && (
              <button className="btn btn-light-primary btn-sm" onClick={() => setSeleccion({ parrafo: -1, texto: '' })}><i className="ph ph-plus me-1" />Por página</button>
            )}
          </div>
          <div className="card-body d-grid gap-3 observaciones">
            {observaciones.length === 0 && (
              <Vacio icono="ph-chat-centered-text" titulo="Aún no hay observaciones"
                texto={esDocente ? 'Seleccione texto del documento para crear la primera.' : 'Su tutor las creará al revisar su documento.'} />
            )}
            {observaciones.map((o) => (
              <TarjetaObservacion key={o._id} obs={o} roles={roles} usuario={usuario} numeroActual={versiones[0]?.numero} accion={accion} />
            ))}
          </div>
        </div>

        <div className="card">
          <div className="card-header d-flex flex-wrap align-items-center justify-content-between gap-2">
            <h5>Dictámenes</h5>
            {puedeDictaminar && <button className="btn btn-primary btn-sm" onClick={() => setDictaminando(true)} disabled={!version}><i className="ph ph-seal-check me-1" />Emitir dictamen</button>}
          </div>
          <div className="card-body">
            {dictamenes.length === 0 && <Vacio icono="ph-seal-check" titulo="Sin dictámenes" texto="El tutor y el oponente emiten el dictamen al terminar su revisión." />}
            <ul className="list-unstyled mb-0 d-grid gap-3">
              {dictamenes.map((d) => (
                <li key={d._id} className={`dictamen-item ${d.estado === 'anulado' ? 'opacity-50' : ''}`}>
                  <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                    <span className={`badge bg-light-${COLOR_RESULTADO[d.resultado] ?? 'secondary'}`}>{RESULTADOS[d.resultado]}</span>
                    <small className="text-muted">Versión {d.version_numero} · {d.autor.nombre} · {fecha(d.fecha)}</small>
                  </div>
                  {d.estado === 'anulado' && <small className="text-danger d-block">Anulado porque {d.motivo_anulacion?.toLowerCase()}</small>}
                  {d.comentario && <p className="mb-1 small">{d.comentario}</p>}
                  <button className="btn btn-link btn-sm p-0" onClick={() => setInforme(d)}><i className="ph ph-file-pdf me-1" />Ver informe</button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {seleccion && version && (
        <NuevaObservacion trabajoId={trabajo.id} version={version} seleccion={seleccion}
          alCerrar={() => setSeleccion(null)} alGuardar={() => { setSeleccion(null); cargar(); }} />
      )}
      {informe && (
        <VisorPdf titulo={`Informe del dictamen de la versión ${informe.version_numero}`} ruta={`/revisiones/dictamenes/${informe._id}/informe`}
          nombreArchivo={`dictamen-v${informe.version_numero}.pdf`} alCerrar={() => setInforme(null)} />
      )}
      {dictaminando && version && (
        <NuevoDictamen trabajoId={trabajo.id} version={version} esTutor={roles.includes('tutor')}
          alCerrar={() => setDictaminando(false)} alGuardar={() => { setDictaminando(false); cargar(); setTimeout(alCambiar, 1500); }} />
      )}
    </div>
  );
}

type PropsTarjeta = {
  obs: Observacion;
  roles: string[];
  usuario: Usuario;
  numeroActual?: number;
  accion: (p: Promise<unknown>, mensaje: string) => void;
};

function TarjetaObservacion({ obs, roles, usuario, numeroActual, accion }: PropsTarjeta) {
  const [respuesta, setRespuesta] = useState('');
  const puedeVerificar = obs.estado === 'atendida' && (obs.autor.id === usuario.id || roles.includes('tutor'));
  const ruta = `/revisiones/observaciones/${obs._id}`;

  return (
    <article className={`observacion observacion--${obs.severidad}`}>
      <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
        <span className={`badge bg-light-${COLOR_SEVERIDAD[obs.severidad] ?? 'secondary'}`}>{SEVERIDADES[obs.severidad]}</span>
        <span className="badge bg-light-secondary">{TIPOS_OBS[obs.tipo]}</span>
        <span className={`badge bg-${COLOR_ESTADO_OBS[obs.estado] ?? 'secondary'} ms-auto`}>{ESTADOS_OBS[obs.estado]}</span>
      </div>
      <small className="text-muted d-block mb-2">
        {obs.autor.nombre} · versión {obs.version_numero}
        {obs.visibilidad === 'docentes' && <> · <i className="ph ph-lock-simple" /> solo docentes</>}
        {obs.ubicacion === 'por_confirmar' && ` · movida a la versión ${obs.version_vigente}, ubicación por confirmar`}
      </small>
      {obs.ancla.texto && <blockquote className="cita">{obs.ancla.texto}</blockquote>}
      {obs.ancla.pagina && <small className="text-muted d-block mb-1"><i className="ph ph-file me-1" />Página {obs.ancla.pagina}</small>}
      <p className="mb-2">{obs.descripcion}</p>
      {obs.propuesta && (
        <div className="propuesta mb-2">
          <small className="text-muted d-block mb-1">Cambio sugerido · {obs.propuesta.estado}</small>
          <span className="parte--eliminado">{obs.propuesta.original}</span> <span className="parte--insertado">{obs.propuesta.sugerido}</span>
          {roles.includes('estudiante') && obs.propuesta.estado === 'pendiente' && (
            <div className="d-flex gap-2 mt-2">
              <button className="btn btn-light-success btn-sm" onClick={() => accion(http.patch(`${ruta}/propuesta`, { decision: 'aceptada' }), 'Propuesta aceptada')}>Aceptar</button>
              <button className="btn btn-light-danger btn-sm" onClick={() => accion(http.patch(`${ruta}/propuesta`, { decision: 'rechazada' }), 'Propuesta rechazada')}>Rechazar</button>
            </div>
          )}
        </div>
      )}
      {obs.respuestas.length > 0 && (
        <div className="d-grid gap-2 mb-2">
          {obs.respuestas.map((r, i) => (
            <div key={i} className="respuesta">
              <strong className="small">{r.autor.nombre}</strong> <small className="text-muted">{fecha(r.fecha)}</small>
              <p className="mb-0 small">{r.texto}</p>
            </div>
          ))}
        </div>
      )}
      <form className="input-group input-group-sm mb-2" onSubmit={(e: FormEvent) => {
        e.preventDefault();
        accion(http.post(`${ruta}/respuestas`, { texto: respuesta }), 'Respuesta enviada');
        setRespuesta('');
      }}>
        <input className="form-control" aria-label="Responder" placeholder="Escriba una respuesta…" value={respuesta} onChange={(e) => setRespuesta(e.target.value)} required />
        <button className="btn btn-primary" aria-label="Enviar respuesta"><i className="ph ph-paper-plane-right" /></button>
      </form>
      <div className="d-flex flex-wrap gap-2">
        {roles.includes('estudiante') && ['abierta', 'reabierta'].includes(obs.estado) && numeroActual && (
          <button className="btn btn-light-primary btn-sm" onClick={() => accion(http.patch(`${ruta}/estado`, { estado: 'atendida', version_numero: numeroActual }), 'Observación atendida')}>
            <i className="ph ph-check me-1" />Atendida en la versión {numeroActual}
          </button>
        )}
        {puedeVerificar && (
          <>
            <button className="btn btn-light-success btn-sm" onClick={() => accion(http.patch(`${ruta}/estado`, { estado: 'verificada' }), 'Observación verificada')}><i className="ph ph-check-circle me-1" />Verificar</button>
            <button className="btn btn-light-warning btn-sm" onClick={() => accion(http.patch(`${ruta}/estado`, { estado: 'reabierta' }), 'Observación reabierta')}><i className="ph ph-arrow-counter-clockwise me-1" />Reabrir</button>
          </>
        )}
      </div>
    </article>
  );
}

type PropsNueva = { trabajoId: number; version: Version; seleccion: Seleccion; alCerrar: () => void; alGuardar: () => void };

function NuevaObservacion({ trabajoId, version, seleccion, alCerrar, alGuardar }: PropsNueva) {
  const avisar = useAvisos();
  const porTexto = seleccion.parrafo >= 0;
  const [datos, setDatos] = useState({ tipo: 'contenido', severidad: 'menor', descripcion: '', visibilidad: 'todos', pagina: 1, sugerido: '' });

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await http.post('/revisiones/observaciones', {
        trabajo_id: trabajoId,
        version_id: version.id,
        version_numero: version.numero,
        ancla: porTexto ? { tipo: 'texto', parrafo: seleccion.parrafo, texto: seleccion.texto } : { tipo: 'pagina', pagina: datos.pagina },
        tipo: datos.tipo,
        severidad: datos.severidad,
        descripcion: datos.descripcion,
        visibilidad: datos.visibilidad,
        propuesta: porTexto && !seleccion.bloque && datos.sugerido ? { original: seleccion.texto, sugerido: datos.sugerido } : undefined,
      });
      avisar('Observación creada');
      alGuardar();
    } catch (err) {
      avisar(textoDeError(err), 'error');
    }
  };

  return (
    <Modal titulo="Nueva observación" alCerrar={alCerrar}>
      <form className="row g-3" onSubmit={guardar}>
        {porTexto ? (
          <div className="col-12">
            <label className="form-label">{seleccion.bloque === 'figura' ? 'Figura observada' : seleccion.bloque === 'tabla' ? 'Tabla observada' : 'Fragmento seleccionado'}</label>
            <blockquote className="cita mb-0">{seleccion.texto}</blockquote>
          </div>
        ) : (
          <div className="col-md-4">
            <label className="form-label" htmlFor="o-pagina">Página</label>
            <input id="o-pagina" className="form-control" type="number" min={1} value={datos.pagina} onChange={(e) => setDatos({ ...datos, pagina: Number(e.target.value) })} />
          </div>
        )}
        <div className="col-md-4">
          <label className="form-label" htmlFor="o-tipo">Tipo</label>
          <select id="o-tipo" className="form-select" value={datos.tipo} onChange={(e) => setDatos({ ...datos, tipo: e.target.value })}>
            {Object.entries(TIPOS_OBS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <div className="col-md-4">
          <label className="form-label" htmlFor="o-sev">Severidad</label>
          <select id="o-sev" className="form-select" value={datos.severidad} onChange={(e) => setDatos({ ...datos, severidad: e.target.value })}>
            {Object.entries(SEVERIDADES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <div className="col-md-4">
          <label className="form-label" htmlFor="o-vis">Visible para</label>
          <select id="o-vis" className="form-select" value={datos.visibilidad} onChange={(e) => setDatos({ ...datos, visibilidad: e.target.value })}>
            <option value="todos">Estudiante y docentes</option>
            <option value="docentes">Solo tutor y oponente</option>
          </select>
        </div>
        <div className="col-12">
          <label className="form-label" htmlFor="o-desc">Observación</label>
          <textarea id="o-desc" className="form-control" required minLength={3} rows={3} placeholder="Explique qué debe mejorar y por qué"
            value={datos.descripcion} onChange={(e) => setDatos({ ...datos, descripcion: e.target.value })} />
        </div>
        {porTexto && !seleccion.bloque && (
          <div className="col-12">
            <label className="form-label" htmlFor="o-sug">Texto sugerido <span className="text-muted">(opcional)</span></label>
            <textarea id="o-sug" className="form-control" rows={2} placeholder="Cómo debería quedar el fragmento"
              value={datos.sugerido} onChange={(e) => setDatos({ ...datos, sugerido: e.target.value })} />
            <small className="text-muted">El estudiante podrá aceptar o rechazar su propuesta.</small>
          </div>
        )}
        <div className="col-12 d-flex justify-content-end gap-2">
          <button type="button" className="btn btn-light-secondary" onClick={alCerrar}>Cancelar</button>
          <button className="btn btn-primary">Guardar observación</button>
        </div>
      </form>
    </Modal>
  );
}

type PropsDictamen = { trabajoId: number; version: Version; esTutor: boolean; alCerrar: () => void; alGuardar: () => void };

function NuevoDictamen({ trabajoId, version, esTutor, alCerrar, alGuardar }: PropsDictamen) {
  const avisar = useAvisos();
  const [resultado, setResultado] = useState('requiere_cambios');
  const [comentario, setComentario] = useState('');
  const [lista, setLista] = useState({ formato: false, citacion: false, etica: false });

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await http.post('/revisiones/dictamenes', {
        trabajo_id: trabajoId, version_id: version.id, version_numero: version.numero,
        resultado, comentario, lista_verificacion: esTutor ? lista : undefined,
      });
      avisar('Dictamen emitido');
      alGuardar();
    } catch (err) {
      avisar(textoDeError(err), 'error');
    }
  };

  return (
    <Modal titulo={`Dictamen de la versión ${version.numero}`} alCerrar={alCerrar}>
      <form className="row g-3" onSubmit={guardar}>
        <div className="col-12">
          <label className="form-label" htmlFor="d-res">Resultado</label>
          <select id="d-res" className="form-select" value={resultado} onChange={(e) => setResultado(e.target.value)}>
            {Object.entries(RESULTADOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        {esTutor && (
          <fieldset className="col-12">
            <legend className="form-label fs-6">Lista de verificación del Anexo 17</legend>
            {(['formato', 'citacion', 'etica'] as const).map((k) => (
              <div key={k} className="form-check">
                <input id={`d-${k}`} className="form-check-input" type="checkbox" checked={lista[k]} onChange={(e) => setLista({ ...lista, [k]: e.target.checked })} />
                <label className="form-check-label" htmlFor={`d-${k}`}>
                  {k === 'formato' ? 'Formato institucional' : k === 'citacion' ? 'Citación y referencias' : 'Ética e integridad académica'}
                </label>
              </div>
            ))}
          </fieldset>
        )}
        <div className="col-12">
          <label className="form-label" htmlFor="d-com">Comentario</label>
          <textarea id="d-com" className="form-control" rows={3} value={comentario} onChange={(e) => setComentario(e.target.value)} />
        </div>
        <div className="col-12 d-flex justify-content-end gap-2">
          <button type="button" className="btn btn-light-secondary" onClick={alCerrar}>Cancelar</button>
          <button className="btn btn-primary">Emitir dictamen</button>
        </div>
      </form>
    </Modal>
  );
}
