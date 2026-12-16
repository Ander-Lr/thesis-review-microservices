import { useState, type FormEvent } from 'react';
import { http, textoDeError } from '../api/http';
import { useAvisos } from './Avisos';
import { CampoCodigo } from './CampoCodigo';

type Configuracion = { secreto: string; uri: string; qr: string };

// Guía al usuario por los tres pasos para enlazar su app autenticadora
export function ConfigurarSegundoFactor({ alActivar }: { alActivar: () => void }) {
  const avisar = useAvisos();
  const [config, setConfig] = useState<Configuracion | null>(null);
  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  const generar = async () => {
    setError('');
    setCargando(true);
    try {
      setConfig(await http.post<Configuracion>('/auth/segundo-factor/configurar'));
    } catch (e) {
      setError(textoDeError(e));
    } finally {
      setCargando(false);
    }
  };

  const activar = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setCargando(true);
    try {
      await http.post('/auth/segundo-factor/activar', { codigo });
      avisar('Verificación en dos pasos activada');
      alActivar();
    } catch (err) {
      setError(textoDeError(err));
      setCodigo('');
    } finally {
      setCargando(false);
    }
  };

  const copiar = () => navigator.clipboard?.writeText(config!.secreto).then(() => avisar('Clave copiada'), () => {});

  return (
    <ol className="pasos-2fa">
      <li>
        <h6>Instale una app autenticadora</h6>
        <p className="text-muted">Google Authenticator, Microsoft Authenticator o Authy, desde la tienda de su teléfono.</p>
      </li>
      <li>
        <h6>Escanee el código QR</h6>
        {config ? (
          <div className="d-flex flex-wrap align-items-center gap-3">
            <img src={config.qr} alt="Código QR para su app autenticadora" className="qr-2fa" width={180} height={180} />
            <div className="small">
              <p className="text-muted mb-1">¿No puede escanear? Ingrese esta clave manualmente:</p>
              <code className="clave-2fa">{config.secreto.match(/.{1,4}/g)!.join(' ')}</code>
              <div><button type="button" className="btn btn-link p-0 mt-1" onClick={copiar}><i className="ph ph-copy me-1" />Copiar clave</button></div>
            </div>
          </div>
        ) : (
          <button type="button" className="btn btn-primary" onClick={generar} disabled={cargando}>
            <i className="ph ph-qr-code me-1" />{cargando ? 'Generando…' : 'Generar código QR'}
          </button>
        )}
      </li>
      <li>
        <h6>Confirme con un código</h6>
        <form onSubmit={activar} className="d-grid gap-2" style={{ maxWidth: 320 }}>
          <CampoCodigo id="codigo-activar" valor={codigo} alCambiar={setCodigo} etiqueta="Código que muestra la app" />
          <button className="btn btn-primary" disabled={!config || cargando || codigo.length !== 6}>Activar verificación</button>
        </form>
      </li>
      {error && <div className="alert alert-danger py-2 mb-0" role="alert">{error}</div>}
    </ol>
  );
}
