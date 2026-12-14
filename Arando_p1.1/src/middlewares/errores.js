import { ErrorEntrada } from './validacion.js';
import { registrar } from '../utils/log.js';
export class ErrorHttp extends Error {
  constructor(estado, mensaje) {
    super(mensaje);
    this.estado = estado;
  }
}
export function resolverError(error, requestId) {
  if (error instanceof ErrorHttp) return { estado: error.estado, mensaje: error.message };
  if (error?.original?.code === '23514' && error.original.constraint === 'sesion_tope_semanal')
    return {
      estado: 409,
      mensaje: 'La sesión supera el máximo de horas semanales permitido para el grupo.',
    };
  if (error?.original?.code === '23514' && error.original.constraint === 'sesion_solapada')
    return { estado: 409, mensaje: 'El grupo ya tiene una sesión en ese horario.' };
  if (error instanceof ErrorEntrada) return { estado: 400, mensaje: error.message };
  registrar('error', 'consulta_no_disponible', { requestId });
  return { estado: 503, mensaje: 'Consulta no disponible.' };
}
