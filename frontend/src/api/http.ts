// Cliente HTTP único de la aplicación
// Todas las rutas van a /api y el navegador solo habla con el API Gateway

const CLAVE_TOKEN = 'tesis_token';

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, mensaje: string) {
    super(mensaje);
    this.status = status;
  }
}

// El token vive en sessionStorage y se borra al cerrar la pestaña
export const sesion = {
  token: () => sessionStorage.getItem(CLAVE_TOKEN),
  guardar: (token: string) => sessionStorage.setItem(CLAVE_TOKEN, token),
  cerrar: () => sessionStorage.clear(),
};

let alExpirar: () => void = () => {};
export function cuandoExpire(accion: () => void) {
  alExpirar = accion;
}

// Los servicios Python responden con detail y los demás con mensaje
function mensajeDeError(cuerpo: unknown, status: number): string {
  if (cuerpo && typeof cuerpo === 'object') {
    const datos = cuerpo as Record<string, unknown>;
    if (typeof datos.mensaje === 'string') return datos.mensaje;
    if (typeof datos.detail === 'string') return datos.detail;
    if (Array.isArray(datos.detail)) return 'Revise los datos ingresados';
  }
  if (status === 503) return 'El servicio no está disponible, intente en unos segundos';
  return `Error inesperado ${status}`;
}

async function solicitar(metodo: string, ruta: string, cuerpo?: unknown): Promise<Response> {
  const cabeceras: Record<string, string> = {};
  const token = sesion.token();
  if (token) cabeceras.Authorization = `Bearer ${token}`;
  let body: BodyInit | undefined;
  if (cuerpo instanceof FormData) body = cuerpo;
  else if (cuerpo !== undefined) {
    cabeceras['Content-Type'] = 'application/json';
    body = JSON.stringify(cuerpo);
  }

  let respuesta: Response;
  try {
    respuesta = await fetch(`/api${ruta}`, { method: metodo, headers: cabeceras, body });
  } catch {
    throw new ApiError(0, 'No se pudo conectar con el servidor');
  }
  if (!respuesta.ok) {
    const texto = await respuesta.text();
    let datos: unknown = null;
    try {
      datos = JSON.parse(texto);
    } catch {
      datos = texto;
    }
    if (respuesta.status === 401 && token) alExpirar();
    throw new ApiError(respuesta.status, mensajeDeError(datos, respuesta.status));
  }
  return respuesta;
}

async function json<T>(metodo: string, ruta: string, cuerpo?: unknown): Promise<T> {
  const respuesta = await solicitar(metodo, ruta, cuerpo);
  const texto = await respuesta.text();
  return (texto ? JSON.parse(texto) : null) as T;
}

export const http = {
  get: <T>(ruta: string) => json<T>('GET', ruta),
  post: <T>(ruta: string, cuerpo?: unknown) => json<T>('POST', ruta, cuerpo),
  put: <T>(ruta: string, cuerpo: unknown) => json<T>('PUT', ruta, cuerpo),
  patch: <T>(ruta: string, cuerpo: unknown) => json<T>('PATCH', ruta, cuerpo),
  delete: <T>(ruta: string) => json<T>('DELETE', ruta),
  // Descarga binaria con el token para ver PDF o informes
  blob: async (ruta: string) => (await solicitar('GET', ruta)).blob(),
};

export function textoDeError(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado';
}

// Lee los datos del token sin validarlo, la validación real la hacen el gateway y los servicios
export function leerToken(token: string): Usuario {
  const base = token.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/');
  const datos = JSON.parse(decodeURIComponent(escape(atob(base))));
  return { id: Number(datos.sub), nombre: datos.nombre, correo: datos.correo, carrera_id: datos.carrera_id, roles: datos.roles ?? [] };
}

export type Usuario = { id: number; nombre: string; correo: string; carrera_id: number | null; roles: string[] };
