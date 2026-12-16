import { useEffect, type ReactNode } from 'react';

type Props = { titulo: string; alCerrar: () => void; ancho?: boolean; children: ReactNode };

// Modal con el marcado de Bootstrap 5 que usa Gradient Able
export function Modal({ titulo, alCerrar, ancho, children }: Props) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && alCerrar();
    window.addEventListener('keydown', tecla);
    document.body.classList.add('modal-open');
    return () => { window.removeEventListener('keydown', tecla); document.body.classList.remove('modal-open'); };
  }, [alCerrar]);

  return (
    <>
      <div className="modal fade show d-block" tabIndex={-1} onClick={alCerrar}>
        <div className={`modal-dialog modal-dialog-centered modal-dialog-scrollable ${ancho ? 'modal-xl' : 'modal-lg'}`} role="dialog" aria-modal="true" aria-label={titulo} onClick={(e) => e.stopPropagation()}>
          <div className="modal-content">
            <div className="modal-header">
              <h5 className="modal-title">{titulo}</h5>
              <button type="button" className="btn-close" onClick={alCerrar} aria-label="Cerrar" />
            </div>
            <div className="modal-body d-grid gap-3">{children}</div>
          </div>
        </div>
      </div>
      <div className="modal-backdrop fade show" />
    </>
  );
}
