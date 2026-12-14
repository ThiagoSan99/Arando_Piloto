import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { crearAplicacion } from '../../src/app.js';
import { crearPostgresTemporal } from './postgres-temporal.js';

test('las cinco rutas leen PostgreSQL 9.5 y preservan la proyección académica', async (t) => {
  const { postgres, archivoSQL } = await crearPostgresTemporal(t);
  await archivoSQL(fileURLToPath(new URL('./lecturas.sql', import.meta.url)));
  const token = randomUUID();
  const { servidor, cerrarBase } = crearAplicacion({ token, postgres });
  try {
    servidor.listen(0, '127.0.0.1');
    await once(servidor, 'listening');
    const base = 'http://127.0.0.1:' + servidor.address().port;
    async function consultar(ruta) {
      const res = await fetch(base + ruta, { headers: { Authorization: 'Bearer ' + token } });
      assert.equal(res.status, 200, ruta);
      const body = await res.text();
      assert.ok(!body.includes('IDENTIDAD-PRUEBA'));
      return JSON.parse(body);
    }
    assert.equal((await consultar('/api/salud')).estado, 'disponible');
    const riesgo = await consultar('/api/estudiantes/E00001/riesgo');
    assert.equal(riesgo.ausencias_efectivas, '1');
    assert.equal(riesgo.punto_focal, 'SIMAT-ORIGEN');
    assert.equal((await consultar('/api/matriculas/1/horas')).horas_cumplidas, '5');
    const alumno = await consultar('/api/estudiantes/E00001/contexto?fecha=2026-01-31');
    assert.equal(alumno.matricula_vigente.id, '1');
    assert.equal(alumno.punto_focal, 'SIMAT-ORIGEN');
    assert.equal(alumno.habilitacion_simat.punto_focal, 'SIMAT-ORIGEN');
    assert.equal(
      (await consultar('/api/estudiantes/E00001/contexto?fecha=2026-02-01')).matricula_vigente,
      null,
    );
    const form = await consultar('/api/formularios/QA/contexto?fecha=2026-01-01');
    assert.equal(form.asignacion_vigente.id, '1');
    assert.equal(form.campos[0].matricula_vigente_id, '1');
    assert.equal(form.campos[0].punto_focal, 'SIMAT-ORIGEN');
    assert.deepEqual(Object.keys(form.docencia.docente).sort(), ['activo', 'codigo', 'id']);
  } finally {
    if (servidor.listening) await new Promise((r) => servidor.close(r));
    await cerrarBase();
  }
});
