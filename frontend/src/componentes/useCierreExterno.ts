import { useEffect, useRef } from 'react';

// Cierra un menú desplegable al hacer clic fuera de él o al presionar Escape
export function useCierreExterno<T extends HTMLElement>(abierto: boolean, cerrar: () => void) {
  const caja = useRef<T>(null);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => { if (!caja.current?.contains(e.target as Node)) cerrar(); };
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar(); };
    document.addEventListener('mousedown', fuera);
    document.addEventListener('keydown', tecla);
    return () => { document.removeEventListener('mousedown', fuera); document.removeEventListener('keydown', tecla); };
  }, [abierto, cerrar]);
  return caja;
}
