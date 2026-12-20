// Nombres legibles para mostrar en pantalla
export const ESTADOS: Record<string, string> = {
  perfil_aprobado: 'Perfil aprobado',
  en_desarrollo: 'En desarrollo',
  en_revision_tutor: 'En revisión del tutor',
  version_final: 'Versión final aprobada',
  revision_oponente: 'Revisión del oponente',
  sustentacion_programada: 'Sustentación programada',
  calificado: 'Calificado',
  expediente_enviado: 'Expediente enviado',
  publicado: 'Publicado',
};

export const ROLES: Record<string, string> = {
  estudiante: 'Estudiante',
  docente: 'Docente',
  tutor: 'Tutor',
  oponente: 'Revisor oponente',
  revisor: 'Revisor',
  director_carrera: 'Director de carrera',
  director_departamento: 'Director de departamento',
  biblioteca: 'Biblioteca',
  administrador: 'Administrador',
};

export const TIPOS_OBS: Record<string, string> = {
  forma: 'Forma',
  contenido: 'Contenido',
  metodologia: 'Metodología',
  citacion: 'Citación',
  redaccion: 'Redacción',
  etica: 'Ética',
};

export const SEVERIDADES: Record<string, string> = {
  critica: 'Crítica',
  mayor: 'Mayor',
  menor: 'Menor',
  sugerencia: 'Sugerencia',
};

export const ESTADOS_OBS: Record<string, string> = {
  abierta: 'Abierta',
  atendida: 'Atendida',
  verificada: 'Verificada',
  reabierta: 'Reabierta',
};

export const RESULTADOS: Record<string, string> = {
  aprobado: 'Aprobado',
  aprobado_con_cambios_menores: 'Aprobado con cambios menores',
  requiere_cambios: 'Requiere cambios',
};

// Fecha sin dos puntos para respetar el estilo de la interfaz
export function fecha(valor: string): string {
  const d = new Date(valor);
  const dia = d.toLocaleDateString('es-EC', { day: 'numeric', month: 'short', year: 'numeric' });
  return `${dia} ${String(d.getHours()).padStart(2, '0')}h${String(d.getMinutes()).padStart(2, '0')}`;
}

export function tamano(bytes: number): string {
  return bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;
}

// Colores de insignia de la plantilla para severidad y estado de una observación
export const COLOR_SEVERIDAD: Record<string, string> = { critica: 'danger', mayor: 'warning', menor: 'primary', sugerencia: 'secondary' };
export const COLOR_ESTADO_OBS: Record<string, string> = { abierta: 'warning', reabierta: 'danger', atendida: 'primary', verificada: 'success' };
export const COLOR_RESULTADO: Record<string, string> = { aprobado: 'success', aprobado_con_cambios_menores: 'primary', requiere_cambios: 'warning' };
