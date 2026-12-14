function urlDeDatos(baseUrl, uid) {
  const url = URL.parse(baseUrl);
  if (!url) throw new Error('El parámetro "baseUrl" debe contener la URL del servidor.');
  if (url.protocol !== 'https:') throw new Error('La conexión con Kobo requiere HTTPS.');
  if (url.username || url.password) throw new Error('Usa una URL de Kobo sin credenciales.');
  if (url.search || url.hash) throw new Error('Usa la URL del servidor sin consulta ni fragmento.');
  if (typeof uid !== 'string' || !/^[A-Za-z0-9_-]+$/.test(uid)) {
    throw new Error('El parámetro "uid" debe contener el identificador del proyecto.');
  }
  url.pathname = url.pathname.replace(/\/+$/, '') + '/api/v2/assets/' + uid + '/data/';
  url.search = '?format=json';
  return url;
}

function validarUrlSiguiente(next, inicial) {
  const url = next && URL.parse(next, inicial);
  if (!url || url.origin !== inicial.origin) {
    throw new Error('El enlace "next" debe pertenecer al mismo origen que la página inicial.');
  }
  if (url.pathname !== inicial.pathname) {
    throw new Error('El enlace "next" debe usar la ruta exacta del formulario.');
  }
  if (
    url.username ||
    url.password ||
    url.hash ||
    url.searchParams.getAll('format').some((f) => f !== 'json')
  ) {
    throw new Error('El enlace "next" tiene un formato inválido.');
  }
  return url;
}

function validarPagina(pagina) {
  if (!Array.isArray(pagina?.results)) {
    throw new Error('La página de Kobo debe contener una lista "results".');
  }
  if (
    pagina.results.some((dato) => dato === null || typeof dato !== 'object' || Array.isArray(dato))
  ) {
    throw new Error('La página de Kobo contiene un envío inválido.');
  }
  if (pagina.next !== null && typeof pagina.next !== 'string') {
    throw new Error('La página de Kobo debe contener un campo "next" válido.');
  }
  return pagina;
}

function errorDeRed(signal, tiempo, mensaje) {
  if (signal?.aborted) return new Error('La lectura de envíos fue cancelada.');
  if (tiempo.aborted) return new Error('La solicitud a la API excedió el tiempo de espera.');
  return new Error(mensaje);
}

async function obtenerPagina(url, { token, fetchImpl, timeoutMs, signal }) {
  const tiempo = globalThis.AbortSignal.timeout(timeoutMs);
  const cancelacion = signal ? globalThis.AbortSignal.any([tiempo, signal]) : tiempo;
  if (cancelacion.aborted) throw new Error('La lectura de envíos fue cancelada.');
  let respuesta;
  try {
    respuesta = await fetchImpl(url.href, {
      method: 'GET',
      headers: { Accept: 'application/json', Authorization: `Token ${token}` },
      redirect: 'manual',
      signal: cancelacion,
    });
  } catch {
    throw errorDeRed(signal, tiempo, 'No se pudo conectar con la API de KoboToolbox.');
  }
  const estado = respuesta?.status;
  if (!Number.isInteger(estado)) throw new Error('La respuesta HTTP de Kobo es inválida.');
  if (estado >= 300 && estado < 400) throw new Error('Kobo intentó redirigir la solicitud.');
  if (estado === 401 || estado === 403)
    throw new Error(`Kobo denegó la lectura por acceso no autorizado (HTTP ${estado}).`);
  if (estado === 404) throw new Error('Kobo no encontró el recurso solicitado (HTTP 404).');
  if (estado < 200 || estado >= 300) throw new Error(`Falló la lectura en Kobo (HTTP ${estado}).`);
  let pagina;
  try {
    pagina = await respuesta.json();
  } catch {
    throw errorDeRed(signal, tiempo, 'Kobo devolvió una respuesta JSON inválida.');
  }
  return validarPagina(pagina);
}

export async function* leerEnvios({
  baseUrl,
  uid,
  token,
  fetchImpl = fetch,
  timeoutMs = 30000,
  signal,
} = {}) {
  const inicial = urlDeDatos(baseUrl, uid);
  if (typeof token !== 'string' || !token || /\s/.test(token)) {
    throw new Error('Configura un "token" válido para acceder a Kobo.');
  }
  if (typeof fetchImpl !== 'function')
    throw new Error('El parámetro "fetchImpl" debe ser una función.');
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2147483647) {
    throw new Error('El parámetro "timeoutMs" debe ser un tiempo de espera positivo válido.');
  }
  const visitadas = new Set();
  let url = inicial;
  while (url) {
    if (visitadas.has(url.href)) throw new Error('Se detectó un ciclo de paginación en Kobo.');
    visitadas.add(url.href);
    const pagina = await obtenerPagina(url, { token, fetchImpl, timeoutMs, signal });
    url = pagina.next === null ? null : validarUrlSiguiente(pagina.next, inicial);
    yield* pagina.results;
  }
}
