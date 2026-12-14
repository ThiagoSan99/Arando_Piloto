import { leerCuerpoJson } from '../../middlewares/cuerpo-json.js';
import { ErrorHttp } from '../../middlewares/errores.js';
import { ErrorEntrada } from '../../middlewares/validacion.js';
import {
  validarCambioSesion,
  validarFiltrosSesion,
  validarFecha,
  validarIdSesion,
  validarMotivo,
  validarNuevaSesion,
} from './sesiones.schema.js';

function sinParametros(consulta) {
  if (consulta.size) throw new ErrorEntrada('Esta operación no admite parámetros de consulta.');
}
function mapaConflicto(error) {
  if (error?.original?.code === '23505' && error.original.constraint?.startsWith('sesion_'))
    throw new ErrorHttp(409, 'Ya existe una sesión para ese grupo y horario.');
  throw error;
}
function post(patron, validar, accion, estado = 201) {
  return {
    patron,
    metodo: 'POST',
    estado,
    admin: true,
    ausente: 'Sesión inexistente.',
    async atender({ segmento, consulta, req, servicios }) {
      sinParametros(consulta);
      const id = segmento === undefined ? undefined : validarIdSesion(segmento);
      const datos = validar(await leerCuerpoJson(req));
      try {
        return await accion(servicios, id, datos);
      } catch (error) {
        return mapaConflicto(error);
      }
    },
  };
}
export const rutasSesiones = [
  post(/^\/api\/admin\/sesiones\/?$/, validarNuevaSesion, (s, _id, d) => s.programarSesion(d)),
  post(
    /^\/api\/admin\/sesiones\/([^/]+)\/cancelar\/?$/,
    validarMotivo,
    (s, id, d) => s.cancelarSesion(id, d.motivo),
    200,
  ),
  post(/^\/api\/admin\/sesiones\/([^/]+)\/reprogramar\/?$/, validarCambioSesion, (s, id, d) =>
    s.reprogramarSesion(id, d),
  ),
  {
    patron: /^\/api\/admin\/sesiones\/?$/,
    admin: true,
    atender: ({ consulta, servicios }) => servicios.listarSesiones(validarFiltrosSesion(consulta)),
  },
  {
    patron: /^\/api\/admin\/sesiones\/asignaciones\/?$/,
    admin: true,
    atender: ({ consulta, servicios }) => {
      if ([...consulta.keys()].some((k) => k !== 'fecha') || consulta.getAll('fecha').length !== 1)
        throw new ErrorEntrada('Indica una sola fecha con el parámetro fecha.');
      return servicios.listarAsignacionesVigentes(validarFecha(consulta.get('fecha')));
    },
  },
  {
    patron: /^\/api\/admin\/sesiones\/([^/]+)\/?$/,
    admin: true,
    ausente: 'Sesión inexistente.',
    atender({ segmento, consulta, servicios }) {
      sinParametros(consulta);
      return servicios.detallarSesion(validarIdSesion(segmento));
    },
  },
];
