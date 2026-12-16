import { useEffect, useState } from 'react';
import { http } from '../api/http';

type Props = { versionId: number; numero: number; alt: string };

// Las figuras se piden con el token, por eso se cargan como blob y no con src directo
export function ImagenFigura({ versionId, numero, alt }: Props) {
  const [url, setUrl] = useState<string | null>(null);
  const [fallo, setFallo] = useState(false);

  useEffect(() => {
    let vigente = true;
    let creada: string | null = null;
    http.blob(`/documentos/versiones/${versionId}/figuras/${numero}`)
      .then((blob) => { creada = URL.createObjectURL(blob); if (vigente) setUrl(creada); })
      .catch(() => vigente && setFallo(true));
    return () => { vigente = false; if (creada) URL.revokeObjectURL(creada); };
  }, [versionId, numero]);

  if (fallo) return <div className="figura-aviso">No se pudo cargar la figura</div>;
  if (!url) return <div className="figura-aviso"><span className="spinner-border spinner-border-sm me-2" />Cargando figura</div>;
  return <img src={url} alt={alt} loading="lazy" />;
}
