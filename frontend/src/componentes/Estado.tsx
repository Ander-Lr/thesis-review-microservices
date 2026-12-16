import { ESTADOS } from '../api/textos';

// Colores de insignia de Gradient Able según la etapa del trabajo
const COLOR: Record<string, string> = {
  perfil_aprobado: 'secondary',
  en_desarrollo: 'warning',
  en_revision_tutor: 'primary',
  revision_oponente: 'primary',
  sustentacion_programada: 'info',
  version_final: 'success',
  calificado: 'success',
  expediente_enviado: 'success',
  publicado: 'success',
};

export function Estado({ valor }: { valor: string }) {
  return <span className={`badge bg-light-${COLOR[valor] ?? 'secondary'}`}>{ESTADOS[valor] ?? valor}</span>;
}
