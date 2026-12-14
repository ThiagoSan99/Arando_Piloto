import { leerConfiguracion } from './config/entorno.js';
import { crearAplicacion } from './app.js';
import { registrar } from './utils/log.js';
import { recibirPeriodicamente } from './integrations/sincronizacion.js';

function iniciar() {
  const config = leerConfiguracion(process.env);
  const { servidor, cerrarBase, sincronizarKobo } = crearAplicacion(config);
  const cancelacion = new globalThis.AbortController();
  let recepcion;
  servidor.once('error', async (error) => {
    registrar('error', 'servidor_http', { codigo: error.code });
    process.exitCode = 1;
    await cerrarBase();
  });
  servidor.listen(config.puerto, '127.0.0.1', () => {
    registrar('info', 'api_disponible', { puerto: config.puerto });
    if (config.kobo) {
      registrar('info', 'recepcion_kobo_activa', { uid: config.kobo.uid, intervalo_segundos: 60 });
      recepcion = recibirPeriodicamente(sincronizarKobo, cancelacion.signal);
    } else registrar('info', 'recepcion_kobo_sin_credencial');
  });
  function cerrar() {
    cancelacion.abort();
    servidor.close(async () => {
      await recepcion;
      await cerrarBase();
    });
  }
  process.once('SIGINT', cerrar);
  process.once('SIGTERM', cerrar);
}
try {
  iniciar();
} catch (error) {
  registrar('error', 'fallo_arranque', { motivo: error.message });
  process.exitCode = 1;
}
