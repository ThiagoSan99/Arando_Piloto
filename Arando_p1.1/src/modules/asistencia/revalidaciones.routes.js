import { leerCuerpoJson } from '../../middlewares/cuerpo-json.js';
import { ErrorEntrada, validarMatricula } from '../../middlewares/validacion.js';
import { validarDecision } from './revalidaciones.schema.js';

export const rutasRevalidaciones = [
  {
    patron: /^\/api\/asistencias\/([^/]+)\/revalidaciones\/?$/,
    metodo: 'POST',
    estado: 201,
    operador: 'revalidación',
    ausente: 'Asistencia inexistente.',
    async atender({ segmento, req, operador, servicios, consulta }) {
      if (consulta.size) throw new ErrorEntrada('Esta operación no admite parámetros de consulta.');
      const id = validarMatricula(segmento, 'Identificador de asistencia inválido.');
      const decision = validarDecision(await leerCuerpoJson(req));
      return servicios.registrarRevalidacion(id, decision, operador);
    },
  },
  {
    patron: /^\/api\/asistencias\/ausencias-pendientes\/?$/,
    operador: 'revalidación',
    atender({ consulta, servicios }) {
      if ([...consulta.keys()].some((campo) => campo !== 'antes'))
        throw new ErrorEntrada('Parámetro de consulta desconocido.');
      const cursores = consulta.getAll('antes');
      if (cursores.length > 1) throw new ErrorEntrada('Indica un solo cursor de asistencia.');
      const antes =
        cursores.length === 0
          ? null
          : validarMatricula(cursores[0], 'Identificador de asistencia inválido.');
      return servicios.listarAusenciasPendientes(antes);
    },
  },
];
