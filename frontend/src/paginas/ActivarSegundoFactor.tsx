import { ConfigurarSegundoFactor } from '../componentes/ConfigurarSegundoFactor';
import { MarcoAcceso } from '../componentes/MarcoAcceso';

type Props = { alActivar: () => void; alSalir: () => void };

// Paso obligatorio para roles que califican o administran, antes de entrar al sistema
export function ActivarSegundoFactor({ alActivar, alSalir }: Props) {
  return (
    <MarcoAcceso ancho titulo="Proteja su cuenta" subtitulo="Su rol califica o administra trabajos, por eso debe activar la verificación en dos pasos. Solo se hace una vez.">
      <ConfigurarSegundoFactor alActivar={alActivar} />
      <div className="text-center mt-3"><button className="btn btn-link" onClick={alSalir}>Salir</button></div>
    </MarcoAcceso>
  );
}
