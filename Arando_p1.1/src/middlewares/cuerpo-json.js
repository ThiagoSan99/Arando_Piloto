import { TextDecoder } from 'node:util';
import { ErrorHttp } from './errores.js';
import { ErrorEntrada } from './validacion.js';

const LIMITE_CUERPO = 16 * 1024;

export async function leerCuerpoJson(req) {
  const tipo = req.headers['content-type']?.split(';', 1)[0].trim().toLowerCase();
  if (tipo !== 'application/json') {
    req.resume();
    throw new ErrorHttp(415, 'Se requiere Content-Type application/json.');
  }
  const bloques = [];
  let longitud = 0;
  try {
    if (Number(req.headers['content-length']) > LIMITE_CUERPO)
      throw new ErrorHttp(413, 'El cuerpo supera 16 KiB.');

    for await (const bloque of req.iterator({ destroyOnReturn: false })) {
      longitud += bloque.length;
      if (longitud > LIMITE_CUERPO) throw new ErrorHttp(413, 'El cuerpo supera 16 KiB.');
      bloques.push(bloque);
    }
  } finally {
    req.resume();
  }

  try {
    const texto = new TextDecoder('utf-8', { fatal: true }).decode(
      Buffer.concat(bloques, longitud),
    );
    return JSON.parse(texto);
  } catch {
    throw new ErrorEntrada('Se requiere un cuerpo JSON válido.');
  }
}
