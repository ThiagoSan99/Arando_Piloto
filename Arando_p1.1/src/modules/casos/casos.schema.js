import { ErrorEntrada, validarMatricula } from '../../middlewares/validacion.js';

const ESTADOS = ['ABIERTA', 'EN_SEGUIMIENTO', 'CERRADA'];

export function validarIdCaso(id) {
  return validarMatricula(id, 'Identificador de caso inválido.');
}

export function validarFiltrosCasos(consulta) {
  if ([...consulta.keys()].some((campo) => campo !== 'estado' && campo !== 'antes'))
    throw new ErrorEntrada('Parámetro de consulta desconocido.');
  if (consulta.getAll('estado').length > 1 || consulta.getAll('antes').length > 1)
    throw new ErrorEntrada('Indica un solo valor por filtro.');
  const estado = consulta.get('estado');
  const antes = consulta.get('antes');
  if (estado !== null && !ESTADOS.includes(estado))
    throw new ErrorEntrada('Estado de caso inválido.');
  return { estado, antes: antes === null ? null : validarIdCaso(antes) };
}

function validarCampos(cuerpo, permitidos) {
  if (
    !cuerpo ||
    typeof cuerpo !== 'object' ||
    Array.isArray(cuerpo) ||
    Object.keys(cuerpo).some((campo) => !permitidos.includes(campo))
  ) {
    throw new ErrorEntrada('Los campos de la actuación son inválidos.');
  }
}

function validarTexto(valor, campo) {
  if (typeof valor !== 'string' || !valor.trim() || valor.includes('\u0000'))
    throw new ErrorEntrada(`El campo ${campo} es inválido.`);
  return valor.trim();
}

export function validarSeguimiento(cuerpo) {
  validarCampos(cuerpo, ['accion', 'observaciones']);
  return {
    tipo: 'SEGUIMIENTO',
    accion: validarTexto(cuerpo.accion, 'accion'),
    observaciones:
      cuerpo.observaciones == null ? null : validarTexto(cuerpo.observaciones, 'observaciones'),
    motivo: null,
  };
}

export function validarCierre(cuerpo) {
  validarCampos(cuerpo, ['motivo']);
  return {
    tipo: 'CIERRE',
    accion: null,
    observaciones: null,
    motivo: validarTexto(cuerpo.motivo, 'motivo'),
  };
}
