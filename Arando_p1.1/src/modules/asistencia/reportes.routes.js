import { validarMatricula } from '../../middlewares/validacion.js';

export const rutasReportes = [
  {
    patron: /^\/api\/reportes\/asistencia\/sesiones\/([^/]+)\/?$/,
    gestor: true,
    ausente: 'Sesión inexistente.',
    atender: ({ segmento, servicios }) => {
      return servicios.reporteSesion(
        validarMatricula(segmento, 'Identificador de sesión inválido.'),
      );
    },
  },
];
