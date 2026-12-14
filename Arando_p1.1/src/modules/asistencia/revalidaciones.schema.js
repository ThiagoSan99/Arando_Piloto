import { ErrorEntrada } from '../../middlewares/validacion.js';

const CAMPOS = ['decision', 'tipo_autorizador', 'autorizado_por', 'motivo'];

function validarTexto(valor) {
  return typeof valor === 'string' && valor.trim().length > 0 && !valor.includes('\u0000');
}

export function validarDecision(cuerpo) {
  if (
    !cuerpo ||
    typeof cuerpo !== 'object' ||
    Array.isArray(cuerpo) ||
    Object.keys(cuerpo).length !== CAMPOS.length ||
    !CAMPOS.every((campo) => Object.hasOwn(cuerpo, campo)) ||
    !['APROBADA', 'RECHAZADA'].includes(cuerpo.decision) ||
    !['DOCENTE', 'COORDINADOR'].includes(cuerpo.tipo_autorizador) ||
    !validarTexto(cuerpo.autorizado_por) ||
    !validarTexto(cuerpo.motivo)
  ) {
    throw new ErrorEntrada('Los campos de la decisión son inválidos.');
  }
  return {
    ...cuerpo,
    autorizado_por: cuerpo.autorizado_por.trim(),
    motivo: cuerpo.motivo.trim(),
  };
}
