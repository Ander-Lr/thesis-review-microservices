import { ESTADOS } from '../api/textos';
import type { Persona } from '../api/tipos';

export type FilaResumen = { estado: string; periodo: string; estudiantes: Persona[]; tutor: Persona | null };

type Tarjeta = { titulo: string; valor: string | number; color: string; icono: string; pie: string; progreso?: number };

const ETAPAS = Object.keys(ESTADOS);
const EN_DESARROLLO = ['perfil_aprobado', 'en_desarrollo'];
const EN_REVISION = ['en_revision_tutor', 'revision_oponente', 'sustentacion_programada'];
const TERMINADOS = ['version_final', 'calificado', 'expediente_enviado', 'publicado'];

// Lo que el estudiante debe hacer o esperar en cada etapa
const SIGUIENTE_PASO: Record<string, string> = {
  perfil_aprobado: 'Espere a que su tutor inicie el desarrollo',
  en_desarrollo: 'Suba una versión de su documento',
  en_revision_tutor: 'Su tutor está revisando la última versión',
  version_final: 'Espere la revisión del oponente',
  revision_oponente: 'El oponente está revisando su trabajo',
  sustentacion_programada: 'Prepare su sustentación',
  calificado: 'Su trabajo ya fue calificado',
  expediente_enviado: 'Biblioteca publicará su trabajo',
  publicado: 'Proceso terminado, ¡felicitaciones!',
};

function tarjetasEstudiante(trabajo: FilaResumen | undefined, usuarioId: number): Tarjeta[] {
  if (!trabajo) {
    return [
      { titulo: 'Estado de mi trabajo', valor: 'Sin registrar', color: 'primary', icono: 'icon-book', pie: 'Su director lo registra al aprobar el perfil' },
      { titulo: 'Siguiente paso', valor: 'Esperar el registro', color: 'warning', icono: 'icon-navigation', pie: 'Le avisaremos en la campana' },
      { titulo: 'Mi tutor', valor: 'Sin asignar', color: 'success', icono: 'icon-user-check', pie: 'Lo asigna su director de carrera' },
      { titulo: 'Avance', valor: '0 %', color: 'info', icono: 'icon-trending-up', pie: 'Del proceso de titulación', progreso: 0 },
    ];
  }
  const etapa = ETAPAS.indexOf(trabajo.estado) + 1;
  const companero = trabajo.estudiantes.find((e) => e.id !== usuarioId);
  return [
    { titulo: 'Estado de mi trabajo', valor: ESTADOS[trabajo.estado] ?? trabajo.estado, color: 'primary', icono: 'icon-book', pie: `Etapa ${etapa} de ${ETAPAS.length}` },
    { titulo: 'Siguiente paso', valor: SIGUIENTE_PASO[trabajo.estado] ?? '—', color: 'warning', icono: 'icon-navigation', pie: 'Según la etapa actual' },
    { titulo: 'Mi tutor', valor: trabajo.tutor?.nombre ?? 'Sin asignar', color: 'success', icono: 'icon-user-check', pie: companero ? `Compañero: ${companero.nombre}` : 'Revisa y aprueba sus versiones' },
    { titulo: 'Avance', valor: `${Math.round((etapa / ETAPAS.length) * 100)} %`, color: 'info', icono: 'icon-trending-up', pie: `Periodo ${trabajo.periodo}`, progreso: etapa / ETAPAS.length },
  ];
}

function tarjetasConteo(filas: FilaResumen[], esDirector: boolean): Tarjeta[] {
  const contar = (estados: string[]) => filas.filter((t) => estados.includes(t.estado)).length;
  const comun = [
    { titulo: 'Trabajos', valor: filas.length, color: 'primary', icono: 'icon-book', pie: esDirector ? 'De su carrera, según los filtros' : 'Donde usted participa' },
    { titulo: 'En desarrollo', valor: contar(EN_DESARROLLO), color: 'info', icono: 'icon-edit', pie: 'El estudiante está escribiendo' },
    { titulo: 'En revisión', valor: contar(EN_REVISION), color: 'warning', icono: 'icon-clock', pie: 'Tutor, oponente o revisores' },
    { titulo: 'Finalizados', valor: contar(TERMINADOS), color: 'success', icono: 'icon-award', pie: 'Versión final o publicados' },
  ];
  if (!esDirector) return comun;
  // El director necesita ver qué trabajos aún no tienen tutor
  return [comun[0]!, comun[2]!, comun[3]!, { titulo: 'Sin tutor', valor: filas.filter((t) => !t.tutor).length, color: 'danger', icono: 'icon-user-x', pie: 'Requieren asignación' }];
}

type Props = { filas: FilaResumen[]; roles: string[]; usuarioId: number; cargando: boolean };

// Tarjetas de resumen de Gradient Able (order-card) con datos útiles para cada rol
export function ResumenTrabajos({ filas, roles, usuarioId, cargando }: Props) {
  const soloEstudiante = roles.length === 1 && roles[0] === 'estudiante';
  const tarjetas = soloEstudiante ? tarjetasEstudiante(filas[0], usuarioId) : tarjetasConteo(filas, roles.includes('director_carrera'));

  return (
    <div className="row">
      {tarjetas.map((t) => (
        <div key={t.titulo} className="col-md-6 col-xl-3">
          <div className={`card bg-grd-${t.color} order-card`}>
            <div className="card-body">
              <h6 className="text-white">{t.titulo}</h6>
              {typeof t.valor === 'number'
                ? <h2 className="text-end text-white"><i className={`feather ${t.icono} float-start`} /><span>{cargando ? '–' : t.valor}</span></h2>
                : <div className="d-flex align-items-center gap-3 my-3 text-white"><i className={`feather ${t.icono}`} /><span className="valor-texto f-w-600">{cargando ? '–' : t.valor}</span></div>}
              {t.progreso !== undefined && <div className="progreso-etapas mb-2"><span style={{ width: `${t.progreso * 100}%` }} /></div>}
              <p className="m-b-0">{t.pie}</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
