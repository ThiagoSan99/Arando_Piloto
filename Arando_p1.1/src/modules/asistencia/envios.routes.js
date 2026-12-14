import { validarMatricula } from '../../middlewares/validacion.js';

export const rutasEnvios = [
  {
    patron: /^\/api\/kobo\/envios\/?$/,
    atender: ({ consulta, servicios }) => {
      const valor = consulta.get('antes');
      const antes =
        valor === null ? null : validarMatricula(valor, 'Identificador de recibo inválido.');
      return servicios.listarEnvios(antes);
    },
  },
];
