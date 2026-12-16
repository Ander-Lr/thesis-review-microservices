// Navegación de la SPA con la History API: URLs limpias (/trabajos/3) sin recargar la página
const CAMBIO = 'cambio-ruta';

// Los enlaces viejos con # (/#/trabajos/3) siguen funcionando
if (window.location.hash.startsWith('#/')) window.history.replaceState(null, '', window.location.hash.slice(1));

export const rutaActual = () => window.location.pathname.replace(/^\/+|\/+$/g, '') || 'trabajos';

export function navegar(ruta: string, reemplazar = false) {
  if (ruta !== window.location.pathname) {
    window.history[reemplazar ? 'replaceState' : 'pushState'](null, '', ruta);
    window.dispatchEvent(new Event(CAMBIO));
  }
  window.scrollTo(0, 0);
}

// Escucha la navegación propia y los botones atrás y adelante del navegador
export function alCambiarRuta(accion: () => void) {
  window.addEventListener('popstate', accion);
  window.addEventListener(CAMBIO, accion);
  return () => {
    window.removeEventListener('popstate', accion);
    window.removeEventListener(CAMBIO, accion);
  };
}

// Los <a href="/..."> internos navegan sin recargar; Ctrl+clic sigue abriendo otra pestaña
export function interceptarEnlaces() {
  const alHacerClic = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const enlace = (e.target as Element).closest('a');
    const destino = enlace?.getAttribute('href');
    if (!enlace || enlace.target || enlace.hasAttribute('download') || !destino?.startsWith('/') || destino.startsWith('//')) return;
    e.preventDefault();
    navegar(destino);
  };
  document.addEventListener('click', alHacerClic);
  return () => document.removeEventListener('click', alHacerClic);
}
