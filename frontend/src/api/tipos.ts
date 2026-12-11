export type Persona = { id: number; nombre: string; correo?: string };

export type Asignacion = { id: number; rol: string; docente_id: number; docente_nombre: string; vigente?: boolean; fecha?: string };

export type Trabajo = {
  id: number;
  titulo: string;
  carrera_id: number;
  periodo: string;
  nrc: string | null;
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
  prerevision: { cumple?: boolean; observaciones?: string[] };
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

export type Parrafo = { texto: string; titulo: boolean };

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
