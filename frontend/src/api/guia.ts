// Qué hace cada rol en el sistema, en el orden en que lo hace
export type Guia = { titulo: string; icono: string; pasos: string[] };

export const GUIAS: Record<string, Guia> = {
  estudiante: {
    titulo: 'Desarrolle su trabajo y atienda las observaciones',
    icono: 'ph-student',
    pasos: [
      'Abra su trabajo desde la tabla de abajo.',
      'En Versiones suba su documento en Word o LaTeX mientras el trabajo esté "En desarrollo".',
      'En Revisión responda cada observación y márquela como atendida al subir la siguiente versión.',
      'La campana le avisa cuando su tutor comenta o el trabajo cambia de estado.',
      'Después de la sustentación vea su nota final en la pestaña Calificación.',
    ],
  },
  docente: {
    titulo: 'Revise los trabajos donde es tutor, oponente o revisor',
    icono: 'ph-chalkboard-teacher',
    pasos: [
      'La tabla muestra solo los trabajos que le asignaron.',
      'En Versiones revise el documento; como tutor registre el porcentaje de similitud.',
      'En Revisión seleccione un párrafo para crear una observación con su severidad.',
      'Verifique las observaciones atendidas y emita el dictamen cuando la versión esté lista.',
      'En Calificación: como tutor califique el trabajo escrito y como revisor la exposición oral el día de la sustentación.',
    ],
  },
  director_carrera: {
    titulo: 'Registre y coordine los trabajos de su carrera',
    icono: 'ph-graduation-cap',
    pasos: [
      'Cuando se apruebe un perfil, créelo con el botón "Nuevo trabajo".',
      'Al crear el trabajo elija su área de conocimiento; el sistema la sugiere según el título.',
      'Abra el trabajo y asigne tutor y oponente.',
      'Cuando el tutor apruebe la versión final, acepte o cambie los dos revisores que propone el sistema.',
      'Avance el estado con los botones "Pasar a…"; el sistema solo muestra los pasos permitidos.',
      'Tras la sustentación revise en Calificación que estén las tres notas y cierre el acta pasando a "Calificado".',
      'Consulte Auditoría para saber quién hizo cada cambio.',
    ],
  },
  director_departamento: {
    titulo: 'Supervise los trabajos de su departamento',
    icono: 'ph-buildings',
    pasos: [
      'Consulte el avance de los trabajos desde la tabla y sus filtros.',
      'Revise en Estructura académica las carreras y sus parámetros.',
    ],
  },
  biblioteca: {
    titulo: 'Publique los trabajos aprobados',
    icono: 'ph-books',
    pasos: [
      'Filtre por el estado "Expediente enviado".',
      'Abra el trabajo y revise la versión final.',
      'Use "Pasar a Publicado" para cerrar el proceso.',
    ],
  },
  administrador: {
    titulo: 'Configure el sistema y cuide la seguridad',
    icono: 'ph-shield-check',
    pasos: [
      'Ajuste en Estructura académica los parámetros de cada carrera.',
      'Revise en Auditoría las acciones registradas.',
      'Si alguien pierde su teléfono, reinicie su verificación en dos pasos desde Mi perfil.',
    ],
  },
};
