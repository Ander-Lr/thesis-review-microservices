import { useEffect, useState } from 'react';

const TAMANOS = [10, 25, 50];

// Pagina una lista en el navegador; vuelve a la primera página cuando la lista cambia
export function usePaginacion<T>(items: T[], inicial = 10) {
  const [porPagina, setPorPagina] = useState(inicial);
  const [pagina, setPagina] = useState(1);
  const paginas = Math.max(1, Math.ceil(items.length / porPagina));

  useEffect(() => { setPagina(1); }, [items, porPagina]);

  const actual = Math.min(pagina, paginas);
  return {
    visibles: items.slice((actual - 1) * porPagina, actual * porPagina),
    pagina: actual, paginas, porPagina, total: items.length, setPagina, setPorPagina,
  };
}

type Props = ReturnType<typeof usePaginacion<unknown>> & { nombre?: string };

// Barra al pie de una tabla: cuántos mostrar, qué se está viendo y las páginas
export function Paginacion({ pagina, paginas, porPagina, total, setPagina, setPorPagina, nombre = 'registros' }: Props) {
  if (total <= TAMANOS[0]!) return null;
  const desde = (pagina - 1) * porPagina + 1;
  const hasta = Math.min(pagina * porPagina, total);
  // Muestra como máximo 5 números alrededor de la página actual
  const inicio = Math.max(1, Math.min(pagina - 2, paginas - 4));
  const numeros = Array.from({ length: Math.min(5, paginas) }, (_, i) => inicio + i);

  return (
    <div className="paginacion d-flex flex-wrap align-items-center justify-content-between gap-3 pt-3">
      <div className="d-flex align-items-center gap-2 text-muted small">
        <label htmlFor={`mostrar-${nombre}`}>Mostrar</label>
        <select id={`mostrar-${nombre}`} className="form-select form-select-sm w-auto" value={porPagina} onChange={(e) => setPorPagina(Number(e.target.value))}>
          {TAMANOS.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <span>{nombre} · {desde}–{hasta} de {total}</span>
      </div>
      <nav aria-label={`Páginas de ${nombre}`}>
        <ul className="pagination pagination-sm mb-0">
          <li className={`page-item ${pagina === 1 ? 'disabled' : ''}`}>
            <button className="page-link" onClick={() => setPagina(pagina - 1)} aria-label="Página anterior"><i className="ph ph-caret-left" /></button>
          </li>
          {numeros.map((n) => (
            <li key={n} className={`page-item ${n === pagina ? 'active' : ''}`}>
              <button className="page-link" onClick={() => setPagina(n)} aria-current={n === pagina ? 'page' : undefined}>{n}</button>
            </li>
          ))}
          <li className={`page-item ${pagina === paginas ? 'disabled' : ''}`}>
            <button className="page-link" onClick={() => setPagina(pagina + 1)} aria-label="Página siguiente"><i className="ph ph-caret-right" /></button>
          </li>
        </ul>
      </nav>
    </div>
  );
}
