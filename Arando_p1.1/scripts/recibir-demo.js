import { readFile } from 'node:fs/promises';
import { abrirBase } from '../src/db/conexion.js';
import { leerConfiguracion } from '../src/config/entorno.js';
import { recibirEnvio } from '../src/modules/asistencia/recepcion.js';
import { UID_DEMO } from './preparar-demo.js';

try {
  const archivo = new URL('../datos/demo/envio.json', import.meta.url);
  const envio = JSON.parse(await readFile(archivo, 'utf8'));
  const { db } = abrirBase(leerConfiguracion(process.env).postgres);
  try {
    const resultado = await recibirEnvio(db, UID_DEMO, envio, ['pruebas@example.invalid']);
    process.stdout.write(JSON.stringify(resultado) + '\n');
  } finally {
    await db.close();
  }
} catch (error) {
  process.stderr.write(
    'No se pudo recibir el envío de prueba. ' + (error.original?.code || error.name) + '\n',
  );
  process.exitCode = 1;
}
