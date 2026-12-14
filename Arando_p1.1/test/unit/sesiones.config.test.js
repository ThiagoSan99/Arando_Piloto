import assert from 'node:assert/strict';
import { test } from 'node:test';
import { leerConfiguracion } from '../../src/config/entorno.js';

const base = { PGDATABASE: 'qa', PGUSER: 'qa', ARANDO_API_TOKEN: 'lectura' };

test('la credencial administrativa es opcional y exclusiva de otros roles', () => {
  assert.equal(leerConfiguracion(base).adminToken, null);
  assert.equal(leerConfiguracion({ ...base, ARANDO_ADMIN_TOKEN: 'admin' }).adminToken, 'admin');
  for (const admin of ['lectura', 'gestor']) {
    assert.throws(() =>
      leerConfiguracion({ ...base, ARANDO_GESTOR_TOKEN: 'gestor', ARANDO_ADMIN_TOKEN: admin }),
    );
  }
  assert.throws(() => leerConfiguracion({ ...base, ARANDO_ADMIN_TOKEN: 'con espacios' }));
});
