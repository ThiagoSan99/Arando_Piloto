import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { crearAplicacion } from '../../src/app.js';
import { abrirBase } from '../../src/db/conexion.js';
import { prepararDemo, UID_KOBO_PILOTO } from '../../scripts/preparar-demo.js';
import { crearPostgresTemporal } from './postgres-temporal.js';

test('administra sesiones, conserva historial y bloquea cambios con marcas', async (t) => {
  const { postgres } = await crearPostgresTemporal(t);
  const { db } = abrirBase(postgres);
  const adminToken = 'sesiones-admin-test';
  const { servidor, cerrarBase } = crearAplicacion({ postgres, token: 'lectura-test', adminToken });
  try {
    await prepararDemo(db, UID_KOBO_PILOTO);
    servidor.listen(0, '127.0.0.1');
    await once(servidor, 'listening');
    const base = `http://127.0.0.1:${servidor.address().port}/api/admin/sesiones`;
    const pedir = (ruta, metodo = 'GET', cuerpo) =>
      fetch(base + ruta, {
        method: metodo,
        headers: {
          Authorization: `Bearer ${adminToken}`,
          ...(cuerpo ? { 'Content-Type': 'application/json' } : {}),
        },
        body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      });
    const asigs = await (await pedir('/asignaciones?fecha=2026-01-10')).json();
    assert.ok(asigs.length > 0);
    const grupo = asigs[0].grupo_docente_id;
    const nueva = await (
      await pedir('', 'POST', {
        grupo_docente_id: String(grupo),
        fecha: '2026-01-10',
        hora_inicio: '08:00',
        hora_fin: '09:00',
      })
    ).json();
    assert.equal(nueva.estado, 'PROGRAMADA');
    const listado = await pedir('?grupo_docente_id=' + grupo);
    assert.equal(listado.status, 200);
    assert.equal((await listado.json()).length, 1);
    assert.equal(
      (
        await pedir('', 'POST', {
          grupo_docente_id: String(grupo),
          fecha: '2026-01-10',
          hora_inicio: '08:30',
          hora_fin: '09:30',
        })
      ).status,
      409,
    );

    const [grupoConTope] = await db.query(
      `SELECT gd.id AS grupo_docente_id, c.horas_presenciales_maximas_semanales AS tope
       FROM arando.grupo_docente gd JOIN arando.grupo g ON g.id=gd.grupo_id
       JOIN arando.clei c ON c.id=g.clei_id
       JOIN arando.asignacion_docente ad ON ad.grupo_docente_id=gd.id AND ad.activa
       WHERE c.horas_presenciales_maximas_semanales IS NOT NULL LIMIT 1`,
      { type: 'SELECT' },
    );
    const horas = Number(grupoConTope.tope);
    const fin = `${String(horas).padStart(2, '0')}:00`;
    const intervalo = {
      grupo_docente_id: String(grupoConTope.grupo_docente_id),
      fecha: '2026-01-13',
      hora_inicio: '00:00',
      hora_fin: fin,
    };
    assert.equal((await pedir('', 'POST', intervalo)).status, 201);
    assert.equal(
      (
        await pedir('', 'POST', {
          ...intervalo,
          hora_inicio: fin,
          hora_fin: `${String(horas + 1).padStart(2, '0')}:00`,
        })
      ).status,
      409,
    );
    const movida = await (
      await pedir(`/${nueva.id}/reprogramar`, 'POST', {
        fecha: '2026-01-11',
        hora_inicio: '09:00',
        hora_fin: '10:00',
        motivo: 'Cambio de aula',
      })
    ).json();
    assert.equal(movida.estado, 'PROGRAMADA');
    assert.equal(movida.reemplaza_sesion_id, nueva.id);
    assert.equal(movida.historial.length, 2);
    assert.equal((await pedir(`/${nueva.id}`)).status, 200);
    assert.equal(
      (await pedir(`/${movida.id}/cancelar`, 'POST', { motivo: 'Jornada suspendida' })).status,
      200,
    );
    const marcada = await (
      await pedir('', 'POST', {
        grupo_docente_id: String(grupo),
        fecha: '2026-01-11',
        hora_inicio: '11:00',
        hora_fin: '12:00',
      })
    ).json();
    await db.query("UPDATE arando.sesion SET estado='REALIZADA' WHERE id=$1", {
      bind: [marcada.id],
    });
    await db.query(
      `INSERT INTO arando.asistencia(estudiante_id, sesion_id, grupo_id, estado)
       SELECT e.id, s.id, s.grupo_id, 'PRESENTE' FROM arando.sesion s
       JOIN arando.grupo g ON g.id=s.grupo_id
       JOIN arando.estudiante e ON e.aula_id=g.aula_id
       WHERE s.id=$1
       LIMIT 1`,
      { bind: [marcada.id] },
    );
    assert.equal(
      (await pedir(`/${marcada.id}/cancelar`, 'POST', { motivo: 'Prueba' })).status,
      409,
    );
    assert.equal(
      (
        await pedir(`/${marcada.id}/reprogramar`, 'POST', {
          fecha: '2026-01-12',
          hora_inicio: '11:00',
          hora_fin: '12:00',
          motivo: 'Nueva fecha',
        })
      ).status,
      409,
    );
  } finally {
    await new Promise((resolve) => servidor.close(resolve));
    await cerrarBase();
  }
});
