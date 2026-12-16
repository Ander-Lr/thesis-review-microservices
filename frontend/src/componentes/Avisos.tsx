import { useCallback, type ReactNode } from 'react';
import { sileo, Toaster } from 'sileo';

type Tipo = 'exito' | 'error' | 'advertencia' | 'info';

// Un solo Toaster de Sileo para toda la aplicación
export function ProveedorAvisos({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <Toaster position="top-right" offset={{ top: 76, right: 16 }} />
    </>
  );
}

const TITULOS: Record<Exclude<Tipo, 'exito'>, string> = {
  error: 'No se pudo completar',
  advertencia: 'Atención',
  info: 'Información',
};

// Misma firma que antes: avisar(texto, tipo). Las páginas no cambian.
export function useAvisos() {
  return useCallback((texto: string, tipo: Tipo = 'exito') => {
    if (tipo === 'exito') {
      sileo.success({ title: texto });
      return;
    }
    const opciones = { title: TITULOS[tipo], description: texto, duration: 6000 };
    if (tipo === 'error') sileo.error(opciones);
    else if (tipo === 'advertencia') sileo.warning(opciones);
    else sileo.info(opciones);
  }, []);
}
