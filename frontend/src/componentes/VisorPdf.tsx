import { useEffect, useState } from 'react';
import { http, textoDeError } from '../api/http';
import { Modal } from './Modal';

type Props = { titulo: string; ruta: string; nombreArchivo: string; alCerrar: () => void };

// Visor de PDF dentro de la página: el usuario no pierde su lugar ni abre pestañas nuevas
export function VisorPdf({ titulo, ruta, nombreArchivo, alCerrar }: Props) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let vigente = true;
    let creada: string | null = null;
    http.blob(ruta)
      .then((blob) => { creada = URL.createObjectURL(blob); if (vigente) setUrl(creada); })
      .catch((e) => vigente && setError(textoDeError(e)));
    return () => { vigente = false; if (creada) URL.revokeObjectURL(creada); };
  }, [ruta]);

  return (
    <Modal titulo={titulo} ancho alCerrar={alCerrar}>
      {error && <div className="alert alert-danger mb-0">{error}</div>}
      {!error && !url && <div className="visor visor--cargando"><span className="spinner-border text-primary me-2" />Preparando el PDF…</div>}
      {url && (
        <>
          <iframe className="visor" src={url} title={titulo} />
          <div className="d-flex justify-content-end gap-2">
            <a className="btn btn-light-primary" href={url} download={nombreArchivo}><i className="ph ph-download-simple me-1" />Descargar</a>
            <button className="btn btn-primary" onClick={alCerrar}>Cerrar</button>
          </div>
        </>
      )}
    </Modal>
  );
}
