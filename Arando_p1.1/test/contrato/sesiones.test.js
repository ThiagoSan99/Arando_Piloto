import assert from 'node:assert/strict';
import { test } from 'node:test';
import { once } from 'node:events';
import { crearApi } from '../../src/http/api.js';

test('rutas de sesiones requieren el token exclusivo admin y validan su contrato', async (t) => {
  const datos = {
    listarSesiones: async (f) => [f],
    listarAsignacionesVigentes: async (fecha) => [{ fecha }],
    detallarSesion: async (id) => ({ id }),
    programarSesion: async (d) => d,
    cancelarSesion: async (id, motivo) => ({ id, motivo }),
    reprogramarSesion: async (id, d) => ({ id, ...d }),
  };
  const api = crearApi(datos, 'lector', 'gestor', { token: 'operador', operador: 'op' }, 'admin');
  api.listen(0, '127.0.0.1');
  await once(api, 'listening');
  t.after(() => new Promise((resolve) => api.close(resolve)));
  const base = `http://127.0.0.1:${api.address().port}/api/admin/sesiones`;
  const req = (path, token, init = {}) =>
    fetch(base + path, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
    });
  assert.equal((await req('', 'lector')).status, 403);
  assert.equal((await req('', 'gestor')).status, 403);
  assert.equal((await req('', 'admin')).status, 200);
  assert.equal((await req('/asignaciones?fecha=2026-01-01', 'admin')).status, 200);
  assert.equal(
    (
      await req('', 'admin', {
        method: 'POST',
        body: JSON.stringify({
          grupo_docente_id: '1',
          fecha: '2026-01-01',
          hora_inicio: '08:00',
          hora_fin: '09:00',
        }),
      })
    ).status,
    201,
  );
  assert.equal(
    (
      await req('/1/reprogramar', 'admin', {
        method: 'POST',
        body: JSON.stringify({
          fecha: '2026-01-02',
          hora_inicio: '08:00',
          hora_fin: '09:00',
          motivo: 'Ajuste',
        }),
      })
    ).status,
    201,
  );
  assert.equal(
    (
      await req('/1/cancelar', 'admin', {
        method: 'POST',
        body: JSON.stringify({ motivo: 'Suspendida' }),
      })
    ).status,
    200,
  );
  assert.equal((await req('/1', 'admin')).status, 200);
});
