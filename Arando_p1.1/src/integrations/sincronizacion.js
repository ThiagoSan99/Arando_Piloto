import { setTimeout as esperar } from 'node:timers/promises';
import { leerEnvios } from './kobo.js';
import { recibirEnvio } from '../modules/asistencia/recepcion.js';
import { ErrorAsistencia } from '../modules/asistencia/formulario.js';
import { registrar } from '../utils/log.js';

export function configuracionKobo(env) {
  const { KOBO_BASE_URL: baseUrl, KOBO_FORM_UID: uid, KOBO_TOKEN: token } = env;
  if (!token) return null;
  if (!baseUrl || !uid)
    throw new Error('Configura KOBO_BASE_URL y KOBO_FORM_UID junto con KOBO_TOKEN.');
  return { baseUrl, uid, token };
}

export async function sincronizar(db, kobo, destinatarios, signal) {
  const total = { creadas: 0, existentes: 0, rechazados: 0 };
  for await (const envio of leerEnvios({ ...kobo, signal })) {
    if (signal?.aborted) break;
    try {
      const recibo = await recibirEnvio(db, kobo.uid, envio, destinatarios);
      if (recibo.estado === 'CREADA') {
        total.creadas++;
        registrar('info', 'asistencia_recibida', {
          envio_id: String(envio._id),
          sesion_id: recibo.sesion_id,
          marcas: recibo.marcas,
        });
      } else total.existentes++;
    } catch (error) {
      if (!(error instanceof ErrorAsistencia)) throw error;
      total.rechazados++;
      const id = String(envio?._id ?? '');
      registrar('error', 'envio_rechazado', {
        envio_id: /^[1-9]\d{0,18}$/.test(id) ? id : null,
        motivo: error.message,
      });
    }
  }
  registrar('info', 'resultado_sincronizacion', total);
  return total;
}

// El siguiente intervalo empieza al finalizar la lectura y sus transacciones.
export async function recibirPeriodicamente(ejecutar, signal, intervaloMs = 60000) {
  while (!signal.aborted) {
    try {
      await ejecutar(signal);
    } catch (error) {
      if (!signal.aborted)
        registrar('error', 'fallo_sincronizacion', {
          motivo: error.name.startsWith('Sequelize') ? 'Error de PostgreSQL.' : error.message,
        });
    }
    if (!signal.aborted) {
      try {
        await esperar(intervaloMs, undefined, { signal });
      } catch (error) {
        if (!signal.aborted) throw error;
      }
    }
  }
}
