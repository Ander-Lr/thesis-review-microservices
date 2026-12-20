import { useEffect, useState } from 'react';
import { http } from './http';
import type { Area } from './tipos';

// El catálogo casi no cambia: se pide una vez por sesión
let pedido: Promise<Area[]> | null = null;

export function useAreas() {
  const [areas, setAreas] = useState<Area[]>([]);
  useEffect(() => {
    pedido ??= http.get<Area[]>('/areas').catch((e) => { pedido = null; throw e; });
    pedido.then(setAreas).catch(() => {});
  }, []);
  return areas;
}

export const nombreArea = (areas: Area[], codigo: string | null | undefined) =>
  areas.find((a) => a.codigo === codigo)?.nombre ?? codigo ?? '';
