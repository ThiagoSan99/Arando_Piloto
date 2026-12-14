import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { QueryTypes } from 'sequelize';
import { crearAplicacion } from '../../src/app.js';
import { configurarRevalidacion } from '../../src/config/entorno.js';
import { abrirBase } from '../../src/db/conexion.js';
import { recibirEnvio } from '../../src/modules/asistencia/recepcion.js';
import { UID_KOBO_PILOTO, prepararDemo } from '../../scripts/preparar-demo.js';
import { crearPostgresTemporal } from './postgres-temporal.js';
import plantilla from '../../datos/demo/envio.json' with { type: 'json' };

import catalogo from '../../src/modules/asistencia/catalogo-z1.json' with { type: 'json' };

const destinatarios = ['alertas@example.invalid'];

function nuevoEnvio(aula, dia, id, estado = 'AUSENTE') {
  const envio = {
    ...plantilla,
    _id: id,
    _uuid: randomUUID(),
    aula,
    docente: catalogo.find((grupo) => grupo.aula === aula).docente,
    fecha: `2026-01-${String(dia).padStart(2, '0')}`,
  };
  for (const campo of Object.keys(envio)) {
    if (campo.startsWith('asistencia_')) delete envio[campo];
  }
  envio[`asistencia_${aula}_1`] = 'PRESENTE';
  envio[`asistencia_${aula}_2`] = estado;
  return envio;
}

test('revalidaciones desde HTTP conservan asistencia, horas, riesgo, reporte e historial', async (t) => {
  const { postgres } = await crearPostgresTemporal(t);
  const { db } = abrirBase(postgres);
  const token = randomUUID();
  const gestorToken = randomUUID();
  const operadorToken = randomUUID();
  const operador = 'operador-prueba';
  const { servidor, cerrarBase } = crearAplicacion({
    postgres,
    token,
    gestorToken,
    revalidacion: { token: operadorToken, operador },
  });
  try {
    await prepararDemo(db, UID_KOBO_PILOTO);
    for (const [aula, dia, id, estado] of [
      ['z1_aula_6', 10, 610],
      ['z1_aula_6', 13, 613, 'PRESENTE'],
      ['z1_aula_7', 11, 710],
      ['z1_aula_9', 12, 910],
      ['z1_aula_10', 14, 1010],
    ]) {
      await recibirEnvio(db, UID_KOBO_PILOTO, nuevoEnvio(aula, dia, id, estado), destinatarios);
    }
    servidor.listen(0, '127.0.0.1');
    await once(servidor, 'listening');
    const base = 'http://127.0.0.1:' + servidor.address().port;
    const pedir = async (
      ruta,
      { metodo = 'GET', quien = operadorToken, cuerpo, tipo = 'application/json' } = {},
    ) => {
      const headers = {};
      if (quien) headers.Authorization = 'Bearer ' + quien;
      if (tipo) headers['Content-Type'] = tipo;
      return fetch(base + ruta, {
        method: metodo,
        headers,
        body:
          cuerpo === undefined
            ? undefined
            : typeof cuerpo === 'string'
              ? cuerpo
              : JSON.stringify(cuerpo),
      });
    };
    const ausencias = await pedir('/api/asistencias/ausencias-pendientes');
    assert.equal(ausencias.status, 200);
    const pendientes = await ausencias.json();
    assert.equal(pendientes.length, 4);
    assert.ok(pendientes.every((fila) => fila.matricula_id !== null));
    assert.ok(pendientes.every((fila) => !Object.hasOwn(fila, 'estado')));
    const idPorCodigo = Object.fromEntries(
      pendientes.map((fila) => [fila.codigo_estudiante, fila.asistencia_id]),
    );
    assert.ok(idPorCodigo['z1_aula_6_2']);
    assert.ok(idPorCodigo['z1_aula_7_2']);
    assert.ok(idPorCodigo['z1_aula_9_2']);
    assert.ok(idPorCodigo['z1_aula_10_2']);
    const [presente] = await db.query(
      `SELECT a.id, a.sesion_id, a.matricula_id FROM arando.asistencia a
       JOIN arando.estudiante e ON e.id=a.estudiante_id WHERE e.codigo='z1_aula_6_1'`,
      { type: QueryTypes.SELECT },
    );
    const [marcas] = await db.query(
      `SELECT ausente.id AS id_ausente, ausente.matricula_id, s.id AS sesion_id
       FROM arando.asistencia ausente JOIN arando.estudiante e ON e.id=ausente.estudiante_id
       JOIN arando.sesion s ON s.id=ausente.sesion_id WHERE e.codigo='z1_aula_6_2' AND ausente.estado='AUSENTE'`,
      { type: QueryTypes.SELECT },
    );
    assert.ok(marcas);
    const ruta = (id) => `/api/asistencias/${id}/revalidaciones`;
    const decision = (tipo_autorizador = 'DOCENTE', extra = {}) => ({
      decision: 'APROBADA',
      tipo_autorizador,
      autorizado_por: 'Docente ficticio',
      motivo: 'Soporte recibido para la validación.',
      ...extra,
    });
    const horasAntes = await pedir(`/api/matriculas/${marcas.matricula_id}/horas`, {
      quien: token,
    });
    assert.equal(horasAntes.status, 200);
    assert.equal((await horasAntes.json()).horas_cumplidas, '2');
    const riesgoAntes = await pedir('/api/estudiantes/z1_aula_6_2/riesgo', { quien: token });
    assert.equal(riesgoAntes.status, 200);
    assert.equal((await riesgoAntes.json()).porcentaje_asistencia, '50.00');
    const idObjetivo = marcas.id_ausente;
    const aprobar = await pedir(ruta(idObjetivo), { metodo: 'POST', cuerpo: decision() });
    assert.equal(aprobar.status, 201);
    const creado = await aprobar.json();
    assert.deepEqual(
      Object.keys(creado).sort(),
      [
        'asistencia_id',
        'autorizado_por',
        'decision',
        'fecha_decision',
        'id',
        'motivo',
        'registrado_por',
        'tipo_autorizador',
      ].sort(),
    );
    assert.equal(creado.asistencia_id, String(idObjetivo));
    assert.equal(creado.decision, 'APROBADA');
    assert.equal(creado.registrado_por, operador);
    assert.match(creado.fecha_decision, /^\d{4}-\d{2}-\d{2}$/);
    const horasDespues = await pedir(`/api/matriculas/${marcas.matricula_id}/horas`, {
      quien: token,
    });
    assert.equal(horasDespues.status, 200);
    const resumenHoras = await horasDespues.json();
    assert.equal(resumenHoras.horas_cumplidas, '4');
    assert.equal(resumenHoras.horas_requeridas, 400);
    assert.equal(resumenHoras.porcentaje_cumplimiento, '1.00');
    const riesgoDespues = await pedir('/api/estudiantes/z1_aula_6_2/riesgo', { quien: token });
    assert.equal(riesgoDespues.status, 200);
    assert.equal((await riesgoDespues.json()).porcentaje_asistencia, '50.00');
    const [caso] = await db.query(
      `SELECT c.estado,c.nivel_actual,c.ausencias_efectivas FROM arando.caso_alerta c
       JOIN arando.estudiante e ON e.id=c.estudiante_id WHERE e.codigo='z1_aula_6_2'`,
      { type: QueryTypes.SELECT },
    );
    assert.deepEqual(caso, { estado: 'ABIERTA', nivel_actual: null, ausencias_efectivas: 0 });
    const [avisosAntes] = await db.query(
      'SELECT count(*)::int AS total FROM arando.notificacion_ausencia',
      { type: QueryTypes.SELECT },
    );
    const informe = await pedir(`/api/reportes/asistencia/sesiones/${marcas.sesion_id}`, {
      quien: gestorToken,
    });
    assert.equal(informe.status, 200);
    const reporte = await informe.json();
    const marcaInforme = reporte.marcas.find((marca) => marca.estudiante === 'z1_aula_6_2');
    assert.equal(marcaInforme.estado, 'AUSENTE');
    assert.equal(marcaInforme.revalidada, true);
    const listaTrasAprobar = await pedir('/api/asistencias/ausencias-pendientes');
    assert.equal(listaTrasAprobar.status, 200);
    assert.ok(
      !(await listaTrasAprobar.json()).some((fila) => fila.asistencia_id === String(idObjetivo)),
    );

    const rechazo = await pedir(ruta(idPorCodigo['z1_aula_7_2']), {
      metodo: 'POST',
      cuerpo: {
        ...decision('COORDINADOR'),
        decision: 'RECHAZADA',
        motivo: 'La evidencia no acredita la ausencia.',
      },
    });
    assert.equal(rechazo.status, 201);
    const rechazado = await rechazo.json();
    assert.equal(rechazado.decision, 'RECHAZADA');
    const [riesgoRechazo] = await db.query(
      `SELECT c.nivel_actual,c.ausencias_efectivas FROM arando.caso_alerta c
       JOIN arando.estudiante e ON e.id=c.estudiante_id WHERE e.codigo='z1_aula_7_2'`,
      { type: QueryTypes.SELECT },
    );
    assert.deepEqual(riesgoRechazo, { nivel_actual: 'TEMPRANA', ausencias_efectivas: 1 });

    await db.query(
      `UPDATE arando.caso_alerta SET estado='CERRADA',fecha_cierre='2026-01-20'
       WHERE estudiante_id=(SELECT id FROM arando.estudiante WHERE codigo='z1_aula_9_2')`,
    );
    const [casoCerradoAntes] = await db.query(
      `SELECT estado,nivel_actual,ausencias_efectivas,fecha_cierre::text FROM arando.caso_alerta
       WHERE estudiante_id=(SELECT id FROM arando.estudiante WHERE codigo='z1_aula_9_2')`,
      { type: QueryTypes.SELECT },
    );
    const carreras = await Promise.all([
      pedir(ruta(idPorCodigo['z1_aula_9_2']), { metodo: 'POST', cuerpo: decision() }),
      pedir(ruta(idPorCodigo['z1_aula_9_2']), { metodo: 'POST', cuerpo: decision('COORDINADOR') }),
    ]);
    assert.deepEqual(carreras.map((r) => r.status).sort(), [201, 409]);
    const filasCompetidas = await db.query(
      `SELECT count(*)::int AS total FROM arando.revalidacion WHERE asistencia_id=$1`,
      { bind: [idPorCodigo['z1_aula_9_2']], type: QueryTypes.SELECT },
    );
    assert.equal(filasCompetidas[0].total, 1);
    const [casoCerradoDespues] = await db.query(
      `SELECT estado,nivel_actual,ausencias_efectivas,fecha_cierre::text FROM arando.caso_alerta
       WHERE estudiante_id=(SELECT id FROM arando.estudiante WHERE codigo='z1_aula_9_2')`,
      { type: QueryTypes.SELECT },
    );
    assert.deepEqual(casoCerradoDespues, casoCerradoAntes);
    const [avisosDespues] = await db.query(
      'SELECT count(*)::int AS total FROM arando.notificacion_ausencia',
      { type: QueryTypes.SELECT },
    );
    assert.deepEqual(avisosDespues, avisosAntes);

    const idSinMatricula = idPorCodigo['z1_aula_10_2'];
    await db.query('UPDATE arando.asistencia SET matricula_id=NULL WHERE id=$1', {
      bind: [idSinMatricula],
    });
    assert.equal(
      (await pedir(ruta(idSinMatricula), { metodo: 'POST', cuerpo: decision() })).status,
      422,
    );
    await db.query(
      "UPDATE arando.asistencia SET matricula_id=(SELECT m.id FROM arando.matricula m JOIN arando.estudiante e ON e.id=m.estudiante_id WHERE e.codigo='z1_aula_10_2') WHERE id=$1",
      { bind: [idSinMatricula] },
    );
    const [sesionSinRealizar] = await db.query(
      'SELECT sesion_id FROM arando.asistencia WHERE id=$1',
      { bind: [idSinMatricula], type: QueryTypes.SELECT },
    );
    await db.query("UPDATE arando.sesion SET estado='CANCELADA' WHERE id=$1", {
      bind: [sesionSinRealizar.sesion_id],
    });
    assert.equal(
      (await pedir(ruta(idSinMatricula), { metodo: 'POST', cuerpo: decision() })).status,
      422,
    );
    await db.query("UPDATE arando.sesion SET estado='REALIZADA' WHERE id=$1", {
      bind: [sesionSinRealizar.sesion_id],
    });

    await db.query(`CREATE FUNCTION arando.fallar_actualizacion_caso_test() RETURNS trigger
      LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fallo tardío de prueba'; END $$`);
    await db.query(`CREATE TRIGGER fallar_actualizacion_caso_test BEFORE UPDATE ON arando.caso_alerta
      FOR EACH ROW EXECUTE PROCEDURE arando.fallar_actualizacion_caso_test()`);
    try {
      assert.equal(
        (await pedir(ruta(idSinMatricula), { metodo: 'POST', cuerpo: decision() })).status,
        503,
      );
      const [reversion] = await db.query(
        'SELECT count(*)::int AS total FROM arando.revalidacion WHERE asistencia_id=$1',
        { bind: [idSinMatricula], type: QueryTypes.SELECT },
      );
      assert.equal(reversion.total, 0);
    } finally {
      await db.query('DROP TRIGGER fallar_actualizacion_caso_test ON arando.caso_alerta');
      await db.query('DROP FUNCTION arando.fallar_actualizacion_caso_test()');
    }

    assert.equal(
      (
        await pedir(ruta(idPorCodigo['z1_aula_6_2']), {
          metodo: 'POST',
          quien: null,
          cuerpo: decision(),
        })
      ).status,
      401,
    );
    assert.equal(
      (
        await pedir(ruta(idPorCodigo['z1_aula_6_2']), {
          metodo: 'POST',
          quien: token,
          cuerpo: decision(),
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await pedir(ruta(idPorCodigo['z1_aula_6_2']), {
          metodo: 'POST',
          quien: gestorToken,
          cuerpo: decision(),
        })
      ).status,
      403,
    );
    assert.equal(
      (await pedir(ruta('99999999'), { metodo: 'POST', cuerpo: decision() })).status,
      404,
    );
    assert.equal(
      (await pedir(ruta(presente.id), { metodo: 'POST', cuerpo: decision() })).status,
      422,
    );
    assert.equal(
      (
        await pedir(ruta(idPorCodigo['z1_aula_6_2']), {
          metodo: 'POST',
          cuerpo: { ...decision(), operador },
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await pedir(ruta(idPorCodigo['z1_aula_6_2']), {
          metodo: 'POST',
          cuerpo: decision(),
          tipo: 'text/plain',
        })
      ).status,
      415,
    );
    assert.equal(
      (
        await pedir(ruta(idPorCodigo['z1_aula_6_2']), {
          metodo: 'POST',
          cuerpo: 'x'.repeat(16 * 1024 + 1),
        })
      ).status,
      413,
    );
    assert.throws(() => configurarRevalidacion({ token: operadorToken }, token, gestorToken));
    assert.throws(() => configurarRevalidacion({ operador }, token, gestorToken));
    assert.throws(() => configurarRevalidacion({ token, operador }, token, gestorToken));
    assert.throws(() =>
      configurarRevalidacion({ token: gestorToken, operador }, token, gestorToken),
    );
  } finally {
    if (servidor.listening) await new Promise((resolve) => servidor.close(resolve));
    await cerrarBase();
    await db.close();
  }
});
