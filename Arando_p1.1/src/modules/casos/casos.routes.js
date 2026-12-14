import { leerCuerpoJson } from '../../middlewares/cuerpo-json.js';
import { ErrorHttp } from '../../middlewares/errores.js';
import { CasoCerrado } from './casos.service.js';
import { ErrorEntrada } from '../../middlewares/validacion.js';
import {
  validarCierre,
  validarFiltrosCasos,
  validarIdCaso,
  validarSeguimiento,
} from './casos.schema.js';

function validarSinConsulta(consulta) {
  if (consulta.size) throw new ErrorEntrada('Esta operación no admite parámetros de consulta.');
}

function rutaActuacion(patron, validar) {
  return {
    patron,
    metodo: 'POST',
    estado: 201,
    operador: 'gestión de casos',
    ausente: 'Caso inexistente.',
    async atender({ segmento, consulta, req, servicios, operador }) {
      validarSinConsulta(consulta);
      const id = validarIdCaso(segmento);
      const datos = validar(await leerCuerpoJson(req));
      try {
        return await servicios.registrarActuacionCaso(id, datos, operador);
      } catch (error) {
        if (error instanceof CasoCerrado) throw new ErrorHttp(409, error.message);
        throw error;
      }
    },
  };
}

export const rutasCasos = [
  {
    patron: /^\/api\/casos\/?$/,
    operador: 'gestión de casos',
    atender: ({ consulta, servicios }) => servicios.listarCasos(validarFiltrosCasos(consulta)),
  },
  {
    patron: /^\/api\/casos\/([^/]+)\/?$/,
    operador: 'gestión de casos',
    ausente: 'Caso inexistente.',
    atender({ segmento, consulta, servicios }) {
      validarSinConsulta(consulta);
      return servicios.detallarCaso(validarIdCaso(segmento));
    },
  },
  rutaActuacion(/^\/api\/casos\/([^/]+)\/seguimientos\/?$/, validarSeguimiento),
  rutaActuacion(/^\/api\/casos\/([^/]+)\/cierre\/?$/, validarCierre),
];
