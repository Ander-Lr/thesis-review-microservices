import type { ReactNode } from 'react';

type Props = { titulo: string; subtitulo?: string; ancho?: boolean; children: ReactNode };

// Pantallas antes de entrar al sistema, con el diseño auth-main v1 de Gradient Able
export function MarcoAcceso({ titulo, subtitulo, ancho, children }: Props) {
  return (
    <div className="auth-main v1 bg-grd-primary">
      <div className="auth-wrapper">
        <div className={`auth-form ${ancho ? 'auth-form--ancho' : ''}`}>
          <div className="card my-5">
            <div className="card-body">
              <div className="text-center">
                <img src="/logo-completo.png" alt="TesisReview" className="img-fluid mb-4" style={{ height: 44 }} />
                <h4 className="f-w-500 mb-1">{titulo}</h4>
                {subtitulo && <p className="mb-4 text-muted">{subtitulo}</p>}
              </div>
              {children}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
