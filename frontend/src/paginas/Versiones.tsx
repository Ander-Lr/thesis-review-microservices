import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { http, textoDeError } from '../api/http';
import { fecha, tamano } from '../api/textos';
import type { Trabajo, Version } from '../api/tipos';
import { useAvisos } from '../componentes/Avisos';
import { Modal } from '../componentes/Modal';

type Cambio = { tipo: string; texto?: string; partes?: { tipo: string; texto: string }[] };
type Comparacion = { anterior: number; nueva: number; resumen: Record<string, number>; cambios: Cambio[] };

export function Versiones({ trabajo, alCambiar }: { trabajo: Trabajo; alCambiar: () => void }) {
  const avisar = useAvisos();
  const [versiones, setVersiones] = useState<Version[]>([]);
  const [pdf, setPdf] = useState<{ url: string; numero: number } | null>(null);
  const [comparacion, setComparacion] = useState<Comparacion | null>(null);
  const [subiendo, setSubiendo] = useState(false);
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
    const blob = await http.blob(`/documentos/versiones/${v.id}/original`);
    const enlace = document.createElement('a');
    enlace.href = URL.createObjectURL(blob);
    enlace.download = v.nombre_original;
    enlace.click();
  };

  const comparar = async (anterior: Version, nueva: Version) => {
    try {
      setComparacion(await http.get<Comparacion>(`/documentos/versiones/${anterior.id}/comparar/${nueva.id}`));
    } catch (err) {
      avisar(textoDeError(err), 'error');
    }
  };

  const integridad = async (v: Version) => {
    const r = await http.get<{ integro: boolean }>(`/documentos/versiones/${v.id}/integridad`);
    avisar(r.integro ? `La versión ${v.numero} está íntegra` : `La versión ${v.numero} fue alterada`, r.integro ? 'exito' : 'error');
  };

  const similitud = async (v: Version) => {
    const valor = window.prompt('Porcentaje de similitud del reporte institucional');
    if (valor === null) return;
    try {
      await http.put(`/documentos/versiones/${v.id}/similitud`, { porcentaje: Number(valor) });
      avisar('Similitud registrada');
      cargar();
    } catch (err) {
      avisar(textoDeError(err), 'error');
    }
  };

  return (
    <section className="tarjeta">
      <h2>Versiones del documento</h2>
      {roles.includes('estudiante') && trabajo.estado === 'en_desarrollo' && (
        <form className="formulario" onSubmit={subir}>
          <div className="campo"><label htmlFor="archivo">Documento Word o proyecto LaTeX en zip</label>
            <input id="archivo" name="archivo" type="file" accept=".docx,.zip" required /></div>
          <div className="campo"><label htmlFor="nota">Nota de cambios</label>
            <input id="nota" name="nota_cambios" maxLength={1000} /></div>
          <div className="formulario__acciones"><button className="boton" disabled={subiendo}>{subiendo ? 'Cargando' : 'Cargar versión'}</button></div>
        </form>
      )}
      {roles.includes('estudiante') && trabajo.estado !== 'en_desarrollo' && (
        <p className="suave">Puede cargar una nueva versión cuando el trabajo esté en desarrollo</p>
      )}
      {versiones.length === 0 && <p className="vacio">Todavía no hay versiones</p>}
      {versiones.map((v, i) => (
        <article key={v.id} className="version">
          <div className="tarjeta__cabecera">
            <h3>Versión {v.numero} {v.final && <span className="insignia insignia--version_final">Final</span>}</h3>
            <span className="suave">{fecha(v.fecha)} · {v.autor_nombre} · {v.formato === 'word' ? 'Word' : 'LaTeX'} · {tamano(v.tamano)}</span>
          </div>
          {v.nota_cambios && <p>{v.nota_cambios}</p>}
          {(v.estado_pdf === 'pendiente' || v.estado_pdf === 'procesando') && <p className="progreso" role="status">Generando PDF</p>}
          {v.estado_pdf === 'error' && (
            <div className="error"><strong>El documento tiene errores</strong><ul>{v.errores.map((e) => <li key={e}>{e}</li>)}</ul></div>
          )}
          {v.estado_pdf === 'listo' && (
            <p className={v.prerevision.cumple ? 'exito' : 'advertencia'}>
              {v.paginas} páginas · {v.prerevision.cumple ? 'Cumple la prerevisión' : v.prerevision.observaciones?.join(' · ')}
            </p>
          )}
          <p className="suave">Similitud {v.similitud === null ? 'sin registrar' : `${v.similitud}%`} · umbral {v.umbral_similitud}% · huella {v.sha256.slice(0, 16)}</p>
          <div className="acciones">
            {v.estado_pdf === 'listo' && <button className="boton boton--secundario" onClick={() => verPdf(v)}>Ver PDF</button>}
            {v.estado_pdf === 'listo' && versiones[i + 1]?.estado_pdf === 'listo' && (
              <button className="boton boton--secundario" onClick={() => comparar(versiones[i + 1]!, v)}>Comparar con la versión {versiones[i + 1]!.numero}</button>
            )}
            <button className="boton boton--secundario" onClick={() => descargar(v)}>Descargar original</button>
            <button className="boton boton--secundario" onClick={() => integridad(v)}>Verificar integridad</button>
            {roles.includes('tutor') && v.estado_pdf === 'listo' && <button className="boton boton--secundario" onClick={() => similitud(v)}>Registrar similitud</button>}
          </div>
        </article>
      ))}

      {pdf && (
        <Modal titulo={`Versión ${pdf.numero}`} ancho alCerrar={() => { URL.revokeObjectURL(pdf.url); setPdf(null); }}>
          <iframe className="visor" src={pdf.url} title={`PDF de la versión ${pdf.numero}`} />
        </Modal>
      )}
      {comparacion && (
        <Modal titulo={`Cambios de la versión ${comparacion.anterior} a la ${comparacion.nueva}`} ancho alCerrar={() => setComparacion(null)}>
          <p className="suave">{comparacion.resumen.insertado} insertados · {comparacion.resumen.eliminado} eliminados · {comparacion.resumen.modificado} modificados</p>
          <div className="comparacion">
            {comparacion.cambios.filter((c) => c.tipo !== 'igual').map((c, i) => (
              <p key={i} className={`cambio cambio--${c.tipo}`}>
                {c.partes ? c.partes.map((p, j) => <span key={j} className={`parte--${p.tipo}`}>{p.texto} </span>) : c.texto}
              </p>
            ))}
          </div>
        </Modal>
      )}
    </section>
  );
}
