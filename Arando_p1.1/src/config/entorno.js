import { configuracionKobo } from '../integrations/sincronizacion.js';

export function configurarRevalidacion(config, lectura, gestor) {
  if (!config) return null;
  const { token, operador } = config;
  if (!token && !operador) return null;
  if (typeof token !== 'string' || !token || typeof operador !== 'string' || !operador.trim()) {
    throw new Error('Configura ARANDO_REVALIDACION_TOKEN y ARANDO_REVALIDACION_OPERADOR juntos.');
  }
  if (token === lectura || token === gestor || /\s/.test(token)) {
    throw new Error('Configura una clave exclusiva de revalidación, sin espacios.');
  }
  if (operador.includes('\u0000')) {
    throw new Error('ARANDO_REVALIDACION_OPERADOR es inválido.');
  }
  return { token, operador: operador.trim() };
}

function puerto(valor, nombre) {
  const numero = Number(valor);
  if (!Number.isInteger(numero) || numero < 1 || numero > 65535)
    throw new Error(`Puerto inválido en ${nombre}.`);
  return numero;
}
export function leerConfiguracion(env) {
  for (const clave of ['PGDATABASE', 'PGUSER', 'ARANDO_API_TOKEN']) {
    if (!env[clave]?.trim()) throw new Error(`Falta configurar ${clave}.`);
  }
  if (/\s/.test(env.ARANDO_API_TOKEN)) throw new Error('ARANDO_API_TOKEN contiene espacios.');
  const gestorToken = env.ARANDO_GESTOR_TOKEN || null;
  if (gestorToken && (gestorToken === env.ARANDO_API_TOKEN || /\s/.test(gestorToken))) {
    throw new Error('Configura una clave exclusiva para la persona gestora, sin espacios.');
  }
  const adminToken = env.ARANDO_ADMIN_TOKEN || null;
  if (
    adminToken &&
    (adminToken === env.ARANDO_API_TOKEN ||
      adminToken === gestorToken ||
      adminToken === env.ARANDO_REVALIDACION_TOKEN ||
      /\s/.test(adminToken))
  ) {
    throw new Error('Configura una clave exclusiva para administración, sin espacios.');
  }
  return {
    puerto: puerto(env.PORT || '3000', 'PORT'),
    token: env.ARANDO_API_TOKEN,
    kobo: configuracionKobo(env),
    uidConsulta: env.KOBO_FORM_UID,
    gestorToken,
    adminToken,
    revalidacion: configurarRevalidacion(
      { token: env.ARANDO_REVALIDACION_TOKEN, operador: env.ARANDO_REVALIDACION_OPERADOR },
      env.ARANDO_API_TOKEN,
      gestorToken,
    ),
    destinatarios: [
      ...new Set(
        (env.ARANDO_AVISOS_DESTINATARIOS || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    ],
    postgres: {
      host: env.PGHOST || '127.0.0.1',
      port: puerto(env.PGPORT || '5433', 'PGPORT'),
      database: env.PGDATABASE,
      username: env.PGUSER,
      password: env.PGPASSWORD,
    },
  };
}
