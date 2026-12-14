import { consultarFormulario } from './formularios.controller.js';
export const rutasFormularios = [
  {
    patron: /^\/api\/formularios\/([^/]+)\/contexto\/?$/,
    atender: consultarFormulario,
    ausente: 'Formulario inexistente.',
  },
];
