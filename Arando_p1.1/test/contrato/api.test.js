import assert from 'node:assert/strict';
import { test } from 'node:test';
import { once } from 'node:events';
import { crearApi } from '../../src/http/api.js';

test('contrato HTTP de las consultas académicas', async (t) => {
  const sinMarcas = { codigo: 'QA A', marcas: '0', nivel_riesgo: null };
  const idGrande = '9007199254740993';
  const datos = {
    verificar: async () => {},
    contextoEstudiante: async (codigo, fecha) =>
      codigo === 'QA A' ? { codigo, fecha, matricula_vigente: null } : null,
    contextoFormulario: async (uid, fecha) =>
      uid === 'QA-KOBO' ? { uid, fecha, campos: [] } : null,
    riesgo: async (codigo) => (codigo === sinMarcas.codigo ? sinMarcas : null),
    horas: async (id) => (id === idGrande ? { matricula_id: id } : null),
  };
  const api = crearApi(datos, 'prueba-local');
  api.listen(0, '127.0.0.1');
  await once(api, 'listening');
  t.after(() => new Promise((resolve) => api.close(resolve)));
  const base = 'http://127.0.0.1:' + api.address().port;
  const headers = { Authorization: 'Bearer prueba-local' };
  const leer = (ruta) => fetch(base + ruta, { headers });

  assert.equal((await fetch(base + '/api/salud')).status, 200);
  assert.equal((await fetch(base + '/api/estudiantes/QA/riesgo')).status, 401);
  const cero = await leer('/api/estudiantes/QA%20A/riesgo/');
  assert.equal(cero.status, 200);
  assert.deepEqual(await cero.json(), sinMarcas);
  assert.equal((await leer('/api/estudiantes/desconocido/riesgo')).status, 404);
  assert.equal((await leer('/api/estudiantes/%FE/riesgo')).status, 400);
  assert.deepEqual(await (await leer('/api/matriculas/' + idGrande + '/horas')).json(), {
    matricula_id: idGrande,
  });
  assert.equal((await leer('/api/matriculas/9223372036854775808/horas')).status, 400);
  assert.equal((await leer('/api/matriculas/2/horas')).status, 404);
  const rutaContexto = '/api/estudiantes/QA%20A/contexto';
  const rutaFormulario = '/api/formularios/QA-KOBO/contexto';
  assert.equal((await fetch(base + rutaFormulario + '?fecha=2026-01-01')).status, 401);
  for (const consulta of ['', '?fecha=2026-02-29', '?fecha=2026-01-01&fecha=2026-01-02']) {
    assert.equal((await leer(rutaContexto + consulta)).status, 400);
  }
  assert.deepEqual(await (await leer(rutaContexto + '?fecha=2024-02-29')).json(), {
    codigo: 'QA A',
    fecha: '2024-02-29',
    matricula_vigente: null,
  });
  assert.deepEqual(await (await leer(rutaFormulario + '?fecha=2026-12-06')).json(), {
    uid: 'QA-KOBO',
    fecha: '2026-12-06',
    campos: [],
  });
  assert.equal((await leer('/api/formularios/desconocido/contexto?fecha=2026-12-06')).status, 404);
  assert.equal((await fetch(base + '/api/salud', { method: 'POST' })).status, 405);
  datos.verificar = async () => {
    throw new Error('Base no disponible');
  };
  assert.equal((await fetch(base + '/api/salud')).status, 503);
});
