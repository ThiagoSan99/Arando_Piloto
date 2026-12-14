import { consultarRiesgo, consultarContexto } from './estudiantes.controller.js';
export const rutasEstudiantes = [
  {
    patron: /^\/api\/estudiantes\/([^/]+)\/riesgo\/?$/,
    atender: consultarRiesgo,
    ausente: 'Estudiante inexistente.',
  },
  {
    patron: /^\/api\/estudiantes\/([^/]+)\/contexto\/?$/,
    atender: consultarContexto,
    ausente: 'Estudiante inexistente.',
  },
];
