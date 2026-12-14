import { consultarHoras } from './matriculas.controller.js';
export const rutasMatriculas = [
  {
    patron: /^\/api\/matriculas\/([^/]+)\/horas\/?$/,
    atender: consultarHoras,
    ausente: 'Matrícula inexistente.',
  },
];
