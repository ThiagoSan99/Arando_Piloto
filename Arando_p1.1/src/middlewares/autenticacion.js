import { createHash, timingSafeEqual } from 'node:crypto';
function huella(texto) {
  return createHash('sha256').update(texto).digest();
}
export function verificarBearer(token) {
  if (!token || /\s/.test(token))
    throw new Error('Configura ARANDO_API_TOKEN con un valor privado sin espacios.');
  const esperado = huella('Bearer ' + token);
  return (cabecera) => timingSafeEqual(esperado, huella(cabecera || ''));
}
