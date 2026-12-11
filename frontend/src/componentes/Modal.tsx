import { useEffect, type ReactNode } from 'react';

type Props = { titulo: string; alCerrar: () => void; ancho?: boolean; children: ReactNode };

export function Modal({ titulo, alCerrar, ancho, children }: Props) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && alCerrar();
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [alCerrar]);

  return (
    <div className="modal__fondo" onClick={alCerrar}>
      <div className={`modal ${ancho ? 'modal--ancho' : ''}`} role="dialog" aria-modal="true" aria-label={titulo} onClick={(e) => e.stopPropagation()}>
        <div className="modal__cabecera">
          <h2>{titulo}</h2>
          <button className="boton boton--texto" onClick={alCerrar} aria-label="Cerrar">✕</button>
        </div>
        <div className="modal__cuerpo">{children}</div>
      </div>
    </div>
  );
}
