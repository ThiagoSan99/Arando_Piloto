import test from 'node:test';
import assert from 'node:assert/strict';
import { recibirPeriodicamente } from '../../src/integrations/sincronizacion.js';

test('la recepción reintenta después de un fallo y se detiene al cancelar', async () => {
  const control = new globalThis.AbortController();
  let ciclos = 0;
  await recibirPeriodicamente(
    async (signal) => {
      assert.equal(signal, control.signal);
      ciclos++;
      if (ciclos === 1) throw new Error('Fallo de prueba');
      control.abort();
    },
    control.signal,
    1,
  );
  assert.equal(ciclos, 2);
});
