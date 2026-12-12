import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { http, textoDeError, type Usuario } from '../api/http';
import { ESTADOS_OBS, fecha, RESULTADOS, SEVERIDADES, TIPOS_OBS } from '../api/textos';
import type { Dictamen, Observacion, Parrafo, Trabajo, Version } from '../api/tipos';
import { useAvisos } from '../componentes/Avisos';
import { Modal } from '../componentes/Modal';

type Seleccion = { parrafo: number; texto: string };

export function Revision({ trabajo, usuario, alCambiar }: { trabajo: Trabajo; usuario: Usuario; alCambiar: () => void }) {
  const avisar = useAvisos();
  const [versiones, setVersiones] = useState<Version[]>([]);
  const [versionId, setVersionId] = useState<number | null>(null);
  const [parrafos, setParrafos] = useState<Parrafo[]>([]);
  const [observaciones, setObservaciones] = useState<Observacion[]>([]);
  const [dictamenes, setDictamenes] = useState<Dictamen[]>([]);
  const [seleccion, setSeleccion] = useState<Seleccion | null>(null);
  const [dictaminando, setDictaminando] = useState(false);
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

  return (
    <div className="revision">
      <section className="tarjeta revision__documento">
        <div className="tarjeta__cabecera">
          <h2>Texto de la versión</h2>
          <select aria-label="Versión" value={versionId ?? ''} onChange={(e) => setVersionId(Number(e.target.value))}>
            {versiones.map((v) => <option key={v.id} value={v.id}>Versión {v.numero}</option>)}
          </select>
        </div>
        {esDocente && <p className="suave">Seleccione un fragmento del texto para crear una observación</p>}
        {versiones.length === 0 && <p className="vacio">No hay versiones procesadas</p>}
        <div className="texto">
          {parrafos.map((p, i) => p.titulo
            ? <h3 key={i}>{p.texto}</h3>
            : <p key={i} className={anclados.has(i) ? 'anclado' : ''} onMouseUp={() => alSeleccionar(i)}>{p.texto}</p>)}
        </div>
      </section>

      <section className="tarjeta revision__panel">
        <div className="tarjeta__cabecera">
          <h2>Observaciones</h2>
          {esDocente && version && (
            <button className="boton boton--secundario" onClick={() => setSeleccion({ parrafo: -1, texto: '' })}>Observación por página</button>
          )}
        </div>
        {observaciones.length === 0 && <p className="vacio">Sin observaciones</p>}
        {observaciones.map((o) => (
          <TarjetaObservacion key={o._id} obs={o} roles={roles} usuario={usuario} numeroActual={versiones[0]?.numero} accion={accion} />
        ))}

        <h2>Dictámenes</h2>
        {(roles.includes('tutor') && trabajo.estado === 'en_revision_tutor') || (roles.includes('oponente') && trabajo.estado === 'revision_oponente')
          ? <button className="boton" onClick={() => setDictaminando(true)} disabled={!version}>Emitir dictamen</button>
          : null}
        {dictamenes.map((d) => (
          <div key={d._id} className={`dictamen ${d.estado === 'anulado' ? 'dictamen--anulado' : ''}`}>
            <strong>{RESULTADOS[d.resultado]}</strong> en la versión {d.version_numero} por {d.autor.nombre}
            <div className="suave">{fecha(d.fecha)}{d.estado === 'anulado' ? ` · anulado porque ${d.motivo_anulacion?.toLowerCase()}` : ''}</div>
            {d.comentario && <p>{d.comentario}</p>}
            <button className="boton boton--texto" onClick={async () => {
              const blob = await http.blob(`/revisiones/dictamenes/${d._id}/informe`);
              window.open(URL.createObjectURL(blob), '_blank', 'noopener');
            }}>Ver informe</button>
          </div>
        ))}
      </section>

      {seleccion && version && (
        <NuevaObservacion trabajoId={trabajo.id} version={version} seleccion={seleccion}
          alCerrar={() => setSeleccion(null)} alGuardar={() => { setSeleccion(null); cargar(); }} />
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
      <div className="tarjeta__cabecera">
        <strong>{TIPOS_OBS[obs.tipo]} · {SEVERIDADES[obs.severidad]}</strong>
        <span className={`insignia insignia--obs-${obs.estado}`}>{ESTADOS_OBS[obs.estado]}</span>
      </div>
      <small className="suave">
        {obs.autor.nombre} · versión {obs.version_numero}
        {obs.visibilidad === 'docentes' && ' · privada entre docentes'}
        {obs.ubicacion === 'por_confirmar' && ` · trasladada a la versión ${obs.version_vigente}, ubicación por confirmar`}
      </small>
      {obs.ancla.texto && <blockquote>{obs.ancla.texto}</blockquote>}
      {obs.ancla.pagina && <p className="suave">Página {obs.ancla.pagina}</p>}
      <p>{obs.descripcion}</p>
      {obs.propuesta && (
        <div className="propuesta">
          <span className="parte--eliminado">{obs.propuesta.original}</span> <span className="parte--insertado">{obs.propuesta.sugerido}</span>
          <div className="suave">Propuesta {obs.propuesta.estado}</div>
          {roles.includes('estudiante') && obs.propuesta.estado === 'pendiente' && (
            <div className="acciones">
              <button className="boton boton--secundario" onClick={() => accion(http.patch(`${ruta}/propuesta`, { decision: 'aceptada' }), 'Propuesta aceptada')}>Aceptar</button>
              <button className="boton boton--secundario" onClick={() => accion(http.patch(`${ruta}/propuesta`, { decision: 'rechazada' }), 'Propuesta rechazada')}>Rechazar</button>
            </div>
          )}
        </div>
      )}
      {obs.respuestas.map((r, i) => (
        <div key={i} className="respuesta"><strong>{r.autor.nombre}</strong> {r.texto} <small className="suave">{fecha(r.fecha)}</small></div>
      ))}
      <form className="responder" onSubmit={(e: FormEvent) => {
        e.preventDefault();
        accion(http.post(`${ruta}/respuestas`, { texto: respuesta }), 'Respuesta enviada');
        setRespuesta('');
      }}>
        <input aria-label="Responder" placeholder="Responder" value={respuesta} onChange={(e) => setRespuesta(e.target.value)} required />
        <button className="boton boton--secundario">Enviar</button>
      </form>
      <div className="acciones">
        {roles.includes('estudiante') && ['abierta', 'reabierta'].includes(obs.estado) && numeroActual && (
          <button className="boton boton--secundario" onClick={() => accion(http.patch(`${ruta}/estado`, { estado: 'atendida', version_numero: numeroActual }), 'Observación atendida')}>
            Atendida en la versión {numeroActual}
          </button>
        )}
        {puedeVerificar && (
          <>
            <button className="boton boton--secundario" onClick={() => accion(http.patch(`${ruta}/estado`, { estado: 'verificada' }), 'Observación verificada')}>Verificar</button>
            <button className="boton boton--secundario" onClick={() => accion(http.patch(`${ruta}/estado`, { estado: 'reabierta' }), 'Observación reabierta')}>Reabrir</button>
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
        propuesta: porTexto && datos.sugerido ? { original: seleccion.texto, sugerido: datos.sugerido } : undefined,
      });
      avisar('Observación creada');
      alGuardar();
    } catch (err) {
      avisar(textoDeError(err), 'error');
    }
  };

  return (
    <Modal titulo="Nueva observación" alCerrar={alCerrar}>
      <form className="formulario" onSubmit={guardar}>
        {porTexto ? <blockquote className="campo--ancho">{seleccion.texto}</blockquote> : (
          <div className="campo"><label htmlFor="o-pagina">Página</label>
            <input id="o-pagina" type="number" min={1} value={datos.pagina} onChange={(e) => setDatos({ ...datos, pagina: Number(e.target.value) })} /></div>
        )}
        <div className="campo"><label htmlFor="o-tipo">Tipo</label>
          <select id="o-tipo" value={datos.tipo} onChange={(e) => setDatos({ ...datos, tipo: e.target.value })}>
            {Object.entries(TIPOS_OBS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select></div>
        <div className="campo"><label htmlFor="o-sev">Severidad</label>
          <select id="o-sev" value={datos.severidad} onChange={(e) => setDatos({ ...datos, severidad: e.target.value })}>
            {Object.entries(SEVERIDADES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select></div>
        <div className="campo"><label htmlFor="o-vis">Visible para</label>
          <select id="o-vis" value={datos.visibilidad} onChange={(e) => setDatos({ ...datos, visibilidad: e.target.value })}>
            <option value="todos">Estudiantes y docentes</option>
            <option value="docentes">Solo tutor y oponente</option>
          </select></div>
        <div className="campo campo--ancho"><label htmlFor="o-desc">Descripción</label>
          <textarea id="o-desc" required minLength={3} rows={3} value={datos.descripcion} onChange={(e) => setDatos({ ...datos, descripcion: e.target.value })} /></div>
        {porTexto && (
          <div className="campo campo--ancho"><label htmlFor="o-sug">Texto sugerido opcional</label>
            <textarea id="o-sug" rows={2} value={datos.sugerido} onChange={(e) => setDatos({ ...datos, sugerido: e.target.value })} /></div>
        )}
        <div className="formulario__acciones"><button className="boton">Guardar observación</button></div>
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
      <form className="formulario" onSubmit={guardar}>
        <div className="campo campo--ancho"><label htmlFor="d-res">Resultado</label>
          <select id="d-res" value={resultado} onChange={(e) => setResultado(e.target.value)}>
            {Object.entries(RESULTADOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select></div>
        {esTutor && (
          <fieldset className="campo campo--ancho">
            <legend>Lista de verificación del Anexo 17</legend>
            {(['formato', 'citacion', 'etica'] as const).map((k) => (
              <label key={k} className="casilla">
                <input type="checkbox" checked={lista[k]} onChange={(e) => setLista({ ...lista, [k]: e.target.checked })} />
                {k === 'formato' ? 'Formato institucional' : k === 'citacion' ? 'Citación y referencias' : 'Ética e integridad académica'}
              </label>
            ))}
          </fieldset>
        )}
        <div className="campo campo--ancho"><label htmlFor="d-com">Comentario</label>
          <textarea id="d-com" rows={3} value={comentario} onChange={(e) => setComentario(e.target.value)} /></div>
        <div className="formulario__acciones"><button className="boton">Emitir dictamen</button></div>
      </form>
    </Modal>
  );
}
