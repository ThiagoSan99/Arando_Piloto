import { leerConfiguracion } from '../src/config/entorno.js';
import { abrirBase } from '../src/db/conexion.js';
import { sincronizar } from '../src/integrations/sincronizacion.js';
import { registrar } from '../src/utils/log.js';

try {
  const config = leerConfiguracion(process.env);
  if (!config.kobo) throw new Error('Configura KOBO_TOKEN en .env.');
  const { db } = abrirBase(config.postgres);
  try {
    const resultado = await sincronizar(db, config.kobo, config.destinatarios);
    if (resultado.rechazados) process.exitCode = 1;
  } finally {
    await db.close();
  }
} catch (error) {
  const motivo = error.name.startsWith('Sequelize') ? 'Error de PostgreSQL.' : error.message;
  registrar('error', 'sincronizacion_interrumpida', { motivo });
  process.exitCode = 1;
}
