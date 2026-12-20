export type Persona = { id: number; nombre: string; correo?: string };

export type Asignacion = { id: number; rol: string; docente_id: number; docente_nombre: string; vigente?: boolean; fecha?: string };

export type Trabajo = {
  id: number;
  titulo: string;
  carrera_id: number;
  periodo: string;
  nrc: string | null;
  area: string | null;
  estado: string;
  estudiantes: Persona[];
  asignaciones: Asignacion[];
  mis_roles: string[];
  siguientes_estados: string[];
};

export type Version = {
  id: number;
  trabajo_id: number;
  numero: number;
  formato: string;
  nombre_original: string;
  tamano: number;
  sha256: string;
  autor_nombre: string;
  nota_cambios: string;
  fecha: string;
  estado_pdf: 'pendiente' | 'procesando' | 'listo' | 'error';
  errores: string[];
  paginas: number | null;
  prerevision: { cumple?: boolean; observaciones?: string[]; figuras?: number; tablas?: number };
  similitud: number | null;
  umbral_similitud: number;
  final: boolean;
};

export type Respuesta = { autor: { nombre: string; rol: string }; texto: string; fecha: string };

export type Observacion = {
  _id: string;
  version_id: number;
  version_numero: number;
  version_vigente: number;
  ubicacion: string;
  ancla: { tipo: string; parrafo?: number; texto?: string; pagina?: number; linea?: number };
  tipo: string;
  severidad: string;
  descripcion: string;
  visibilidad: string;
  propuesta: { original: string; sugerido: string; estado: string } | null;
  autor: { id: number; nombre: string; rol: string };
  estado: string;
  atendida_en_version?: number;
  respuestas: Respuesta[];
  creada_en: string;
};

export type Dictamen = {
  _id: string;
  version_id: number;
  version_numero: number;
  resultado: string;
  comentario: string;
  estado: string;
  motivo_anulacion?: string;
  autor: { nombre: string; rol: string };
  fecha: string;
};

// Un bloque del documento: párrafo, título, pie de figura, figura o tabla, en el orden original
export type Parrafo = {
  texto: string;
  titulo: boolean;
  pie?: boolean;
  de_figura?: boolean;
  figura?: number;
  leyenda?: string | null;
  disponible?: boolean;
  formato?: string;
  tabla?: string[][];
};

export type Carrera = {
  id: number;
  nombre: string;
  departamento_id: number;
  nivel: string;
  modalidad: string;
  norma_citacion: string;
  paginas_min: number;
  paginas_max: number;
  umbral_similitud: number;
  requiere_oponente: boolean;
};

export type Contexto = { carrera_id: number | null; roles: string[] };

export type Sesion = { token: string; contextos: Contexto[]; debe_activar_segundo_factor: boolean };

export type Perfil = {
  id: number;
  correo: string;
  nombre: string;
  tipo: string;
  telefono: string | null;
  segundo_factor_activo: boolean;
  segundo_factor_obligatorio: boolean;
  roles: { rol: string; carrera_id: number | null; periodo: string }[];
};

export type Area = { codigo: string; nombre: string; campo_cine: string; codigo_unesco: string | null; descripcion: string };

export type SugerenciaArea = { codigo: string; nombre: string; coincidencias: string[] };

export type AreaDocente = { area: string; nombre: string; prioridad: number };

export type MateriaDocente = { nrc: string; codigo: string; nombre: string; pao: number; horas: number | null; area: string | null; area_nombre: string | null };

export type CargaDocente = MateriaDocente & { docente: string; correo: string };

export type PerfilDocente = {
  correo: string;
  nombre: string;
  titulos: { titulo: string; nivel: string; campo: string | null }[];
  areas: AreaDocente[];
  materias: MateriaDocente[];
  horas_semanales: number;
  estudiantes_uic: number;
};

export type Candidato = {
  docente_id: number;
  nombre: string;
  correo: string;
  prioridad: number;
  afinidad: string;
  areas: AreaDocente[];
  titulos: { titulo: string; nivel: string }[];
  materias: { nrc: string; nombre: string; pao: number }[];
  carga: number;
  estudiantes_uic: number;
  propuesto: boolean;
};

export type PropuestaRevisores = { area: string; requeridos: number; candidatos: Candidato[]; aviso: string | null };

export type Componente = 'escrito' | 'oral';

export type CriterioRubrica = { clave: string; nombre: string; maximo: number; peso?: number };

export type Calificacion = {
  componente: Componente;
  docente_id: number;
  docente_nombre: string;
  puntajes: Record<string, number>;
  nota: number;
  observacion: string | null;
  actualizado_en: string;
};

export type VistaCalificacion = {
  rubrica: Record<Componente, { nombre: string; rol: string; ponderacion: number; criterios: CriterioRubrica[] }>;
  cerrada: boolean;
  componente_propio: Componente | null;
  puede_calificar: boolean;
  calificaciones: Calificacion[];
  resumen: { escrito: number | null; oral: number | null; revisores_calificados: number; completa: boolean; final: number | null; aprobado: boolean | null };
  pendientes: { escrito: boolean; revisores: number };
};
