import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as esperar } from 'node:timers/promises';
import { leerEnvios } from '../../src/integrations/kobo.js';

async function recolectar(iterable) {
  const items = [];
  for await (const item of iterable) {
    items.push(item);
  }
  return items;
}

function crearRespuesta({ status = 200, body, jsonError = false }) {
  return {
    status,
    async json() {
      if (jsonError) {
        throw new Error('json roto');
      }
      return body;
    },
  };
}

test('pagina resultados y sigue next del mismo origen/ruta', async () => {
  const llamadas = [];
  const fetchImpl = async (url, opciones) => {
    llamadas.push({ url, opciones });
    if (llamadas.length === 1) {
      return crearRespuesta({
        body: {
          results: [{ id: 1 }, { id: 2 }],
          next: 'https://kobo.example/api/v2/assets/ABC123/data/?limit=2&start=2',
        },
      });
    }
    return crearRespuesta({
      body: {
        results: [{ id: 3 }],
        next: null,
      },
    });
  };

  const items = await recolectar(
    leerEnvios({
      baseUrl: 'https://kobo.example',
      uid: 'ABC123',
      token: 'secreto',
      fetchImpl,
    }),
  );

  assert.deepEqual(items, [{ id: 1 }, { id: 2 }, { id: 3 }]);
  assert.equal(llamadas.length, 2);
  assert.equal(llamadas[0].url, 'https://kobo.example/api/v2/assets/ABC123/data/?format=json');
  assert.equal(llamadas[1].url, 'https://kobo.example/api/v2/assets/ABC123/data/?limit=2&start=2');
  assert.equal(llamadas[0].opciones.method, 'GET');
  assert.equal(llamadas[0].opciones.headers.Authorization, 'Token secreto');
  assert.equal(llamadas[0].opciones.headers.Accept, 'application/json');
  assert.equal(llamadas[0].opciones.redirect, 'manual');
});

test('acepta baseUrl con prefijo de ruta y construye la ruta exacta', async () => {
  const urls = [];
  const fetchImpl = async (url) => {
    urls.push(url);
    return crearRespuesta({ body: { results: [], next: null } });
  };

  await recolectar(
    leerEnvios({
      baseUrl: 'https://kobo.example/prefijo/',
      uid: 'form_1',
      token: 't',
      fetchImpl,
    }),
  );

  assert.deepEqual(urls, ['https://kobo.example/prefijo/api/v2/assets/form_1/data/?format=json']);
});

test('rechaza entradas inválidas', async () => {
  const casos = [
    [{ uid: 'u', token: 't', fetchImpl: async () => ({}) }, /"baseUrl"/],
    [
      { baseUrl: 'http://kobo.example', uid: 'u', token: 't', fetchImpl: async () => ({}) },
      /HTTPS/,
    ],
    [
      {
        baseUrl: 'https://user:pass@kobo.example',
        uid: 'u',
        token: 't',
        fetchImpl: async () => ({}),
      },
      /credenciales/,
    ],
    [
      { baseUrl: 'https://kobo.example?x=1', uid: 'u', token: 't', fetchImpl: async () => ({}) },
      /consulta ni fragmento/,
    ],
    [
      { baseUrl: 'https://kobo.example', uid: '../x', token: 't', fetchImpl: async () => ({}) },
      /"uid"/,
    ],
    [
      { baseUrl: 'https://kobo.example', uid: 'u', token: '', fetchImpl: async () => ({}) },
      /"token"/,
    ],
    [{ baseUrl: 'https://kobo.example', uid: 'u', token: 't', fetchImpl: null }, /"fetchImpl"/],
    [
      {
        baseUrl: 'https://kobo.example',
        uid: 'u',
        token: 't',
        fetchImpl: async () => ({}),
        timeoutMs: 0,
      },
      /"timeoutMs"/,
    ],
  ];

  for (const [opciones, patron] of casos) {
    await assert.rejects(() => recolectar(leerEnvios(opciones)), patron);
  }
});

test('rechaza next con origen distinto', async () => {
  const fetchImpl = async () =>
    crearRespuesta({
      body: { results: [], next: 'https://otro.example/api/v2/assets/ABC/data/?format=json' },
    });

  await assert.rejects(
    () =>
      recolectar(
        leerEnvios({ baseUrl: 'https://kobo.example', uid: 'ABC', token: 't', fetchImpl }),
      ),
    /mismo origen/,
  );
});

test('rechaza next con ruta distinta', async () => {
  const fetchImpl = async () =>
    crearRespuesta({
      body: { results: [], next: 'https://kobo.example/api/v2/assets/OTRO/data/?format=json' },
    });

  await assert.rejects(
    () =>
      recolectar(
        leerEnvios({ baseUrl: 'https://kobo.example', uid: 'ABC', token: 't', fetchImpl }),
      ),
    /ruta exacta/,
  );
});

test('rechaza next con credenciales, http, fragmento o formato XML', async () => {
  const malos = [
    'https://user@kobo.example/api/v2/assets/ABC/data/?format=json',
    'http://kobo.example/api/v2/assets/ABC/data/?format=json',
    'https://kobo.example/api/v2/assets/ABC/data/?format=json#x',
    'https://kobo.example/api/v2/assets/ABC/data/?format=xml',
  ];

  for (const next of malos) {
    const fetchImpl = async () => crearRespuesta({ body: { results: [], next } });
    await assert.rejects(
      () =>
        recolectar(
          leerEnvios({ baseUrl: 'https://kobo.example', uid: 'ABC', token: 't', fetchImpl }),
        ),
      /next/,
    );
  }
});

test('detecta ciclos de paginación', async () => {
  const fetchImpl = async () =>
    crearRespuesta({
      body: {
        results: [{ id: 1 }],
        next: 'https://kobo.example/api/v2/assets/ABC/data/?format=json',
      },
    });

  await assert.rejects(
    () =>
      recolectar(
        leerEnvios({ baseUrl: 'https://kobo.example', uid: 'ABC', token: 't', fetchImpl }),
      ),
    /ciclo/,
  );
});

test('rechaza redirecciones', async () => {
  const fetchImpl = async () => ({
    status: 302,
    async json() {
      return {};
    },
  });

  await assert.rejects(
    () =>
      recolectar(
        leerEnvios({ baseUrl: 'https://kobo.example', uid: 'ABC', token: 't', fetchImpl }),
      ),
    /redirigir/,
  );
});

test('maneja errores HTTP sin filtrar detalles sensibles', async () => {
  const fetchImpl = async () =>
    crearRespuesta({
      status: 401,
      body: { detail: 'Token secreto inválido para https://kobo.example' },
    });

  await assert.rejects(
    () =>
      recolectar(
        leerEnvios({
          baseUrl: 'https://kobo.example',
          uid: 'ABC',
          token: 'TOKENSECRETO',
          fetchImpl,
        }),
      ),
    (error) => {
      assert.equal(error instanceof Error, true);
      assert.match(error.message, /acceso no autorizado/);
      assert.doesNotMatch(error.message, /TOKENSECRETO/);
      assert.doesNotMatch(error.message, /detail/);
      assert.doesNotMatch(error.message, /kobo\.example\/api/);
      return true;
    },
  );
});

test('rechaza JSON inválido y forma de página inválida', async () => {
  const jsonMalo = async () => crearRespuesta({ body: null, jsonError: true });
  await assert.rejects(
    () =>
      recolectar(
        leerEnvios({
          baseUrl: 'https://kobo.example',
          uid: 'ABC',
          token: 't',
          fetchImpl: jsonMalo,
        }),
      ),
    /JSON/,
  );

  const sinResults = async () => crearRespuesta({ body: { next: null } });
  await assert.rejects(
    () =>
      recolectar(
        leerEnvios({
          baseUrl: 'https://kobo.example',
          uid: 'ABC',
          token: 't',
          fetchImpl: sinResults,
        }),
      ),
    /results/,
  );

  const nextMalo = async () => crearRespuesta({ body: { results: [], next: 123 } });
  await assert.rejects(
    () =>
      recolectar(
        leerEnvios({
          baseUrl: 'https://kobo.example',
          uid: 'ABC',
          token: 't',
          fetchImpl: nextMalo,
        }),
      ),
    /next/,
  );
});

test('aplica timeout por solicitud', async () => {
  const fetchImpl = (_url, { signal }) => esperar(1000, undefined, { signal });

  await assert.rejects(
    () =>
      recolectar(
        leerEnvios({
          baseUrl: 'https://kobo.example',
          uid: 'ABC',
          token: 't',
          fetchImpl,
          timeoutMs: 10,
        }),
      ),
    /tiempo de espera/,
  );
});

test('convierte fallos de red en error en español sin detalles sensibles', async () => {
  const fetchImpl = async () => {
    throw new Error('fallo en socket hacia https://kobo.example con Token abc');
  };

  await assert.rejects(
    () =>
      recolectar(
        leerEnvios({ baseUrl: 'https://kobo.example', uid: 'ABC', token: 'abc', fetchImpl }),
      ),
    (error) => {
      assert.match(error.message, /No se pudo conectar con la API/);
      assert.doesNotMatch(error.message, /Token abc/);
      assert.doesNotMatch(error.message, /socket/);
      return true;
    },
  );
});

test('soporta cancelación externa con AbortSignal', async () => {
  const controlador = new globalThis.AbortController();
  const fetchImpl = (_url, opciones) =>
    new Promise((_resolve, reject) => {
      opciones.signal.addEventListener('abort', () => {
        const err = new Error('aborted');
        err.name = 'AbortError';
        reject(err);
      });
    });

  const promesa = assert.rejects(
    () =>
      recolectar(
        leerEnvios({
          baseUrl: 'https://kobo.example',
          uid: 'ABC',
          token: 't',
          fetchImpl,
          signal: controlador.signal,
        }),
      ),
    /cancelada/,
  );
  controlador.abort();
  await promesa;
});

test('no llama a fetchImpl cuando la validación falla', async () => {
  let llamadas = 0;
  const fetchImpl = async () => {
    llamadas += 1;
    return crearRespuesta({ body: { results: [], next: null } });
  };

  await assert.rejects(() =>
    recolectar(leerEnvios({ baseUrl: 'ftp://x', uid: 'A', token: 't', fetchImpl })),
  );
  assert.equal(llamadas, 0);
});
