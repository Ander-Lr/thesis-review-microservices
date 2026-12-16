import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { http, textoDeError } from '../api/http';
import { fecha, tamano } from '../api/textos';
import type { Trabajo, Version } from '../api/tipos';
import { useAvisos } from '../componentes/Avisos';
import { Modal } from '../componentes/Modal';
import { Vacio } from '../componentes/Vacio';

type Cambio = { tipo: string; texto?: string; partes?: { tipo: string; texto: string }[] };
type Comparacion = { anterior: number; nueva: number; resumen: Record<string, number>; cambios: Cambio[] };

export function Versiones({ trabajo, alCambiar }: { trabajo: Trabajo; alCambiar: () => void }) {
  const avisar = useAvisos();
  const [versiones, setVersiones] = useState<Version[]>([]);
  const [pdf, setPdf] = useState<{ url: string; numero: number } | null>(null);
  const [comparacion, setComparacion] = useState<Comparacion | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [similitudDe, setSimilitudDe] = useState<Version | null>(null);
  const [porcentaje, setPorcentaje] = useState('');
  const roles = trabajo.mis_roles;

  const cargar = useCallback(() => {
    http.get<Version[]>(`/documentos/trabajos/${trabajo.id}/versiones`).then(setVersiones).catch((e) => avisar(textoDeError(e), 'error'));
  }, [trabajo.id, avisar]);

  useEffect(() => { cargar(); }, [cargar]);

  // Mientras haya versiones en proceso se consulta su estado cada pocos segundos
  useEffect(() => {
    if (!versiones.some((v) => v.estado_pdf === 'pendiente' || v.estado_pdf === 'procesando')) return;
    const espera = setTimeout(() => { cargar(); alCambiar(); }, 3000);
    return () => clearTimeout(espera);
  }, [versiones, cargar, alCambiar]);

  const subir = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formulario = new FormData(e.currentTarget);
    setSubiendo(true);
    try {
      await http.post('/documentos/trabajos/' + trabajo.id + '/versiones', formulario);
      avisar('Versión recibida, el PDF se está generando');
      (e.target as HTMLFormElement).reset();
      cargar();
      alCambiar();
    } catch (err) {
      avisar(textoDeError(err), 'error');
    } finally {
      setSubiendo(false);
    }
  };

  const verPdf = async (v: Version) => {
    try {
      const blob = await http.blob(`/documentos/versiones/${v.id}/pdf`);
      setPdf({ url: URL.createObjectURL(blob), numero: v.numero });
    } catch (err) {
      avisar(textoDeError(err), 'error');
    }
  };

  const descargar = async (v: Version) => {
    try {
      const blob = await http.blob(`/documentos/versiones/${v.id}/original`);
      const enlace = document.createElement('a');
      enlace.href = URL.createObjectURL(blob);
      enlace.download = v.nombre_original;
      enlace.click();
    } catch (err) {
      avisar(textoDeError(err), 'error');
    }
  };

  const comparar = async (anterior: Version, nueva: Version) => {
    try {
      setComparacion(await http.get<Comparacion>(`/documentos/versiones/${anterior.id}/comparar/${nueva.id}`));
    } catch (err) {
      avisar(textoDeError(err), 'error');
    }
  };

  const integridad = async (v: Version) => {
    try {
      const r = await http.get<{ integro: boolean }>(`/documentos/versiones/${v.id}/integridad`);
      avisar(r.integro ? `La versión ${v.numero} está íntegra` : `La versión ${v.numero} fue alterada`, r.integro ? 'exito' : 'error');
    } catch (err) {
      avisar(textoDeError(err), 'error');
    }
  };

  const similitud = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await http.put(`/documentos/versiones/${similitudDe!.id}/similitud`, { porcentaje: Number(porcentaje) });
      avisar('Similitud registrada');
      setSimilitudDe(null);
      setPorcentaje('');
      cargar();
    } catch (err) {
      avisar(textoDeError(err), 'error');
    }
  };

  const esEstudiante = roles.includes('estudiante');

  return (
    <>
      {esEstudiante && (
        <div className="card">
          <div className="card-header">
            <h5>Subir una nueva versión</h5>
            <small className="text-muted">Al subirla, el sistema genera el PDF, revisa el formato y avisa a su tutor.</small>
          </div>
          <div className="card-body">
            {trabajo.estado === 'en_desarrollo' ? (
              <form className="row g-3 align-items-end" onSubmit={subir}>
                <div className="col-lg-5">
                  <label className="form-label" htmlFor="archivo">Documento</label>
                  <input id="archivo" name="archivo" type="file" className="form-control" accept=".docx,.zip" required aria-describedby="ayuda-archivo" />
                </div>
                <div className="col-lg-5">
                  <label className="form-label" htmlFor="nota">Qué cambió <span className="text-muted">(opcional)</span></label>
                  <input id="nota" name="nota_cambios" className="form-control" maxLength={1000} placeholder="Ej. Corregí el marco teórico según las observaciones" />
                </div>
                <div className="col-lg-2 d-grid">
                  <button className="btn btn-primary btn-campo" disabled={subiendo}>
                    {subiendo ? <><span className="spinner-border spinner-border-sm me-2" />Subiendo</> : <><i className="ph ph-upload-simple me-1" />Subir</>}
                  </button>
                </div>
                <small id="ayuda-archivo" className="col-12 text-muted mt-2">Formatos: Word (.docx) o proyecto LaTeX comprimido en .zip, hasta 50 MB.</small>
              </form>
            ) : (
              <div className="alert bg-light-primary border-0 mb-0 d-flex gap-2 align-items-center">
                <i className="ph ph-info f-20" />
                Solo puede subir versiones mientras el trabajo está "En desarrollo". Su tutor o director cambia el estado cuando corresponde.
              </div>
            )}
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header d-flex align-items-center justify-content-between">
          <h5>Versiones del documento</h5>
          {versiones.length > 0 && <span className="badge bg-light-primary">{versiones.length} {versiones.length === 1 ? 'versión' : 'versiones'}</span>}
        </div>
        <div className="card-body">
          {versiones.length === 0 && (
            <Vacio icono="ph-files" titulo="Todavía no hay versiones"
              texto={esEstudiante ? 'Suba su primer documento con el formulario de arriba.' : 'Aparecerán aquí cuando el estudiante suba su documento.'} />
          )}
          <ul className="list-unstyled mb-0 lista-versiones">
            {versiones.map((v, i) => {
              const procesando = v.estado_pdf === 'pendiente' || v.estado_pdf === 'procesando';
              const anterior = versiones[i + 1];
              return (
                <li key={v.id} className="version-item">
                  <span className={`avtar avtar-s ${v.final ? 'bg-light-success' : 'bg-light-primary'} f-w-600`}>v{v.numero}</span>
                  <div className="flex-grow-1 min-w-0">
                    <div className="d-flex flex-wrap align-items-center gap-2">
                      <h6 className="mb-0">Versión {v.numero}</h6>
                      {v.final && <span className="badge bg-success">Versión final</span>}
                      {procesando && <span className="badge bg-light-warning"><span className="spinner-border spinner-border-sm me-1" style={{ width: 10, height: 10 }} />Generando PDF</span>}
                      {v.estado_pdf === 'listo' && <span className="badge bg-light-success">PDF listo</span>}
                      {v.estado_pdf === 'error' && <span className="badge bg-light-danger">Con errores</span>}
                    </div>
                    <p className="text-muted small mb-2 meta-version">
                      <span><i className="ph ph-calendar-blank" />{fecha(v.fecha)}</span>
                      <span><i className="ph ph-user" />{v.autor_nombre}</span>
                      <span><i className="ph ph-file-text" />{v.formato === 'word' ? 'Word' : 'LaTeX'} · {tamano(v.tamano)}</span>
                    </p>
                    {v.nota_cambios && <p className="nota-version mb-2">{v.nota_cambios}</p>}
                    {v.estado_pdf === 'error' && (
                      <div className="alert alert-danger py-2 small">
                        <strong>El documento tiene errores y no se pudo procesar:</strong>
                        <ul className="mb-0 ps-3">{v.errores.map((e) => <li key={e}>{e}</li>)}</ul>
                      </div>
                    )}
                    <div className="d-flex flex-wrap gap-2 mb-3">
                      {v.estado_pdf === 'listo' && (
                        <>
                          <span className="badge bg-light-secondary"><i className="ph ph-book-open me-1" />{v.paginas} páginas</span>
                          {v.prerevision.figuras !== undefined && (
                            <span className="badge bg-light-secondary"><i className="ph ph-image me-1" />{v.prerevision.figuras} figuras · {v.prerevision.tablas} tablas</span>
                          )}
                          <span className={`badge ${v.prerevision.cumple ? 'bg-light-success' : 'bg-light-warning'}`} title={v.prerevision.observaciones?.join(' · ')}>
                            <i className={`ph ${v.prerevision.cumple ? 'ph-check-circle' : 'ph-warning'} me-1`} />
                            {v.prerevision.cumple ? 'Cumple la prerevisión' : `Prerevisión: ${v.prerevision.observaciones?.length ?? 0} observaciones`}
                          </span>
                        </>
                      )}
                      <span className={`badge ${v.similitud === null ? 'bg-light-secondary' : v.similitud > v.umbral_similitud ? 'bg-light-danger' : 'bg-light-success'}`}>
                        <i className="ph ph-copy me-1" />Similitud {v.similitud === null ? 'sin registrar' : `${v.similitud} %`} · máx. {v.umbral_similitud} %
                      </span>
                      <span className="badge bg-light-secondary" title={v.sha256}><i className="ph ph-fingerprint me-1" />{v.sha256.slice(0, 10)}</span>
                    </div>
                    {!v.prerevision.cumple && v.estado_pdf === 'listo' && (v.prerevision.observaciones?.length ?? 0) > 0 && (
                      <ul className="small text-muted mb-3 ps-3">{v.prerevision.observaciones!.map((o) => <li key={o}>{o}</li>)}</ul>
                    )}
                    <div className="d-flex flex-wrap gap-2">
                      {v.estado_pdf === 'listo' && <button className="btn btn-primary btn-sm" onClick={() => verPdf(v)}><i className="ph ph-eye me-1" />Ver PDF</button>}
                      {v.estado_pdf === 'listo' && anterior?.estado_pdf === 'listo' && (
                        <button className="btn btn-light-primary btn-sm" onClick={() => comparar(anterior, v)}><i className="ph ph-git-diff me-1" />Comparar con v{anterior.numero}</button>
                      )}
                      <button className="btn btn-light-secondary btn-sm" onClick={() => descargar(v)}><i className="ph ph-download-simple me-1" />Original</button>
                      <button className="btn btn-light-secondary btn-sm" onClick={() => integridad(v)}><i className="ph ph-shield-check me-1" />Verificar integridad</button>
                      {roles.includes('tutor') && v.estado_pdf === 'listo' && (
                        <button className="btn btn-light-warning btn-sm" onClick={() => setSimilitudDe(v)}><i className="ph ph-percent me-1" />Registrar similitud</button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      {pdf && (
        <Modal titulo={`Versión ${pdf.numero}`} ancho alCerrar={() => { URL.revokeObjectURL(pdf.url); setPdf(null); }}>
          <iframe className="visor" src={pdf.url} title={`PDF de la versión ${pdf.numero}`} />
        </Modal>
      )}
      {comparacion && (
        <Modal titulo={`Cambios de la versión ${comparacion.anterior} a la ${comparacion.nueva}`} ancho alCerrar={() => setComparacion(null)}>
          <div className="d-flex flex-wrap gap-2">
            <span className="badge bg-light-success">{comparacion.resumen.insertado} añadidos</span>
            <span className="badge bg-light-danger">{comparacion.resumen.eliminado} eliminados</span>
            <span className="badge bg-light-primary">{comparacion.resumen.modificado} modificados</span>
          </div>
          <div className="comparacion">
            {comparacion.cambios.filter((c) => c.tipo !== 'igual').map((c, i) => (
              <p key={i} className={`cambio cambio--${c.tipo}`}>
                {c.partes ? c.partes.map((p, j) => <span key={j} className={`parte--${p.tipo}`}>{p.texto} </span>) : c.texto}
              </p>
            ))}
          </div>
        </Modal>
      )}
      {similitudDe && (
        <Modal titulo={`Similitud de la versión ${similitudDe.numero}`} alCerrar={() => setSimilitudDe(null)}>
          <form className="d-grid gap-3" onSubmit={similitud}>
            <p className="mb-0">Ingrese el porcentaje del reporte de similitud institucional. El umbral de su carrera es {similitudDe.umbral_similitud} %.</p>
            <div>
              <label className="form-label" htmlFor="porcentaje">Porcentaje de similitud</label>
              <div className="input-group">
                <input id="porcentaje" type="number" className="form-control" min={0} max={100} step={0.1} required autoFocus
                  value={porcentaje} onChange={(e) => setPorcentaje(e.target.value)} />
                <span className="input-group-text">%</span>
              </div>
            </div>
            <div className="d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-light-secondary" onClick={() => setSimilitudDe(null)}>Cancelar</button>
              <button className="btn btn-primary">Registrar</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
