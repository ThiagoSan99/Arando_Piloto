import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { QueryTypes } from 'sequelize';
import { crearAplicacion } from '../../src/app.js';
import { abrirBase } from '../../src/db/conexion.js';
import { recibirEnvio } from '../../src/modules/asistencia/recepcion.js';
import { UID_KOBO_PILOTO, prepararDemo } from '../../scripts/preparar-demo.js';
import { crearPostgresTemporal } from './postgres-temporal.js';
import plantilla from '../../datos/demo/envio.json' with { type: 'json' };
import catalogo from '../../src/modules/asistencia/catalogo-z1.json' with { type: 'json' };

const destinatarios = ['casos@example.invalid'];

function nuevoEnvio(aula, dia, id) {
  const envio = {
    ...plantilla,
    _id: id,
    _uuid: randomUUID(),
    aula,
    docente: catalogo.find((grupo) => grupo.aula === aula).docente,
    fecha: `2026-02-${String(dia).padStart(2, '0')}`,
  };
  for (const campo of Object.keys(envio)) if (campo.startsWith('asistencia_')) delete envio[campo];
  envio[`asistencia_${aula}_1`] = 'PRESENTE';
  envio[`asistencia_${aula}_2`] = 'AUSENTE';
  return envio;
}

test('gestión de casos: permisos, actuaciones atómicas, historial, cierre y legado en PostgreSQL 9.5', async (t) => {
  const { postgres } = await crearPostgresTemporal(t);
  const { db } = abrirBase(postgres);
  const lectura = randomUUID();
  const gestor = randomUUID();
  const operadorToken = randomUUID();
  const operador = 'operador-casos-prueba';
  const { servidor, cerrarBase } = crearAplicacion({
    postgres,
    token: lectura,
    gestorToken: gestor,
    revalidacion: { token: operadorToken, operador },
  });
  try {
    await prepararDemo(db, UID_KOBO_PILOTO);
    await recibirEnvio(db, UID_KOBO_PILOTO, nuevoEnvio('z1_aula_6', 10, 4610), destinatarios);
    await recibirEnvio(db, UID_KOBO_PILOTO, nuevoEnvio('z1_aula_7', 11, 4711), destinatarios);
    // Un caso legado sin actuaciones no requiere una fila de actuación sintética.
    await db.query(`INSERT INTO arando.caso_alerta(estudiante_id,nivel_actual,ausencias_efectivas)
      SELECT id,'AMARILLA',2 FROM arando.estudiante WHERE codigo='z1_aula_10_2'`);
    servidor.listen(0, '127.0.0.1');
    await once(servidor, 'listening');
    const base = 'http://127.0.0.1:' + servidor.address().port;
    const pedir = (
      ruta,
      { metodo = 'GET', quien = operadorToken, cuerpo, headersExtra = {} } = {},
    ) => {
      const headers = { ...headersExtra };
      if (quien) headers.Authorization = 'Bearer ' + quien;
      if (cuerpo !== undefined) headers['Content-Type'] = 'application/json';
      return fetch(base + ruta, {
        method: metodo,
        headers,
        body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      });
    };
    const ids = async () =>
      db.query(
        `SELECT c.id::text AS id,e.codigo FROM arando.caso_alerta c
      JOIN arando.estudiante e ON e.id=c.estudiante_id ORDER BY c.id`,
        { type: QueryTypes.SELECT },
      );
    const casosAntes = await ids();
    const id6 = casosAntes.find((fila) => fila.codigo === 'z1_aula_6_2').id;
    const id7 = casosAntes.find((fila) => fila.codigo === 'z1_aula_7_2').id;
    const id9 = casosAntes.find((fila) => fila.codigo === 'z1_aula_10_2').id;
    const ruta = (id) => `/api/casos/${id}`;

    for (const [quien, estado] of [
      [null, 401],
      [randomUUID(), 401],
      [lectura, 403],
      [gestor, 403],
    ]) {
      assert.equal((await pedir('/api/casos', { quien })).status, estado);
      assert.equal(
        (
          await pedir(`${ruta(id6)}/seguimientos`, {
            metodo: 'POST',
            quien,
            cuerpo: { accion: 'Llamar' },
          })
        ).status,
        estado,
      );
      assert.equal(
        (
          await pedir(`${ruta(id6)}/cierre`, {
            metodo: 'POST',
            quien,
            cuerpo: { motivo: 'Resuelto' },
          })
        ).status,
        estado,
      );
    }
    const lista = await pedir('/api/casos');
    assert.equal(lista.status, 200);
    assert.ok((await lista.json()).every((caso) => !Object.hasOwn(caso, 'historial')));
    assert.equal((await pedir('/api/casos?estado=NO_EXISTE')).status, 400);
    assert.equal((await pedir('/api/casos?estado=ABIERTA')).status, 200);
    assert.equal((await pedir(`${ruta(id6)}/`)).status, 200);
    assert.equal((await pedir('/api/casos/999999999999999999')).status, 404);

    for (const cuerpo of [
      null,
      {},
      { accion: '' },
      { accion: '   ' },
      { accion: 'ok', observaciones: 3 },
      { accion: 'ok', extra: true },
      { accion: 'ok\u0000bad' },
    ]) {
      assert.equal(
        (await pedir(`${ruta(id6)}/seguimientos`, { metodo: 'POST', cuerpo })).status,
        400,
      );
    }
    for (const cuerpo of [
      null,
      {},
      { motivo: '' },
      { motivo: ' ' },
      { motivo: 'finalizado', extra: true },
    ]) {
      assert.equal((await pedir(`${ruta(id6)}/cierre`, { metodo: 'POST', cuerpo })).status, 400);
    }
    const seguimiento = await pedir(`${ruta(id6)}/seguimientos`, {
      metodo: 'POST',
      cuerpo: { accion: 'Contactar acudiente', observaciones: 'Se deja mensaje.' },
    });
    assert.equal(seguimiento.status, 201);
    const creado = await seguimiento.json();
    assert.equal(creado.actuacion.tipo, 'SEGUIMIENTO');
    assert.equal(creado.actuacion.responsable, operador);
    assert.equal(creado.actuacion.accion, 'Contactar acudiente');
    assert.equal(creado.actuacion.observaciones, 'Se deja mensaje.');
    assert.equal(creado.caso.estado, 'EN_SEGUIMIENTO');
    const segundo = await pedir(`${ruta(id6)}/seguimientos`, {
      metodo: 'POST',
      cuerpo: { accion: 'Reintentar', observaciones: null },
    });
    assert.equal(segundo.status, 201);
    const detalle = await pedir(ruta(id6));
    assert.equal(detalle.status, 200);
    const historial = (await detalle.json()).historial;
    assert.deepEqual(
      historial.map((a) => a.accion),
      ['Contactar acudiente', 'Reintentar'],
    );
    assert.ok(BigInt(historial[0].id) < BigInt(historial[1].id));
    assert.equal((await pedir('/api/casos?estado=CERRADA')).status, 200);

    // Un seguimiento que compite con el cierre ocurre antes de éste o recibe 409.
    const [cierreConcurrente, seguimientoConcurrente] = await Promise.all([
      pedir(`${ruta(id6)}/cierre`, { metodo: 'POST', cuerpo: { motivo: 'Gestión concluida' } }),
      pedir(`${ruta(id6)}/seguimientos`, {
        metodo: 'POST',
        cuerpo: { accion: 'Seguimiento en carrera' },
      }),
    ]);
    assert.equal(cierreConcurrente.status, 201);
    assert.ok([201, 409].includes(seguimientoConcurrente.status));
    const cierreDetalle = await (await pedir(ruta(id6))).json();
    assert.equal(cierreDetalle.estado, 'CERRADA');
    assert.equal(cierreDetalle.historial.filter((a) => a.tipo === 'CIERRE').length, 1);
    assert.equal(cierreDetalle.historial.at(-1).tipo, 'CIERRE');
    assert.equal(cierreDetalle.historial.length, seguimientoConcurrente.status === 201 ? 4 : 3);
    assert.equal(
      (
        await pedir(`${ruta(id6)}/seguimientos`, {
          metodo: 'POST',
          cuerpo: { accion: 'Ya cerrado' },
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await pedir(`${ruta(id6)}/cierre`, {
          metodo: 'POST',
          cuerpo: { motivo: 'Cierre repetido' },
        })
      ).status,
      409,
    );

    // Fallar el insert de la actuación revierte también el cambio de estado del caso.
    await db.query(`CREATE FUNCTION arando.fallar_actuacion_caso_test() RETURNS trigger AS $$
      BEGIN RAISE EXCEPTION 'fallo de prueba'; END; $$ LANGUAGE plpgsql`);
    await db.query(`CREATE TRIGGER fallar_actuacion_caso_test BEFORE INSERT ON arando.actuacion_caso
      FOR EACH ROW EXECUTE PROCEDURE arando.fallar_actuacion_caso_test()`);
    const fallo = await pedir(`${ruta(id7)}/seguimientos`, {
      metodo: 'POST',
      cuerpo: { accion: 'Debe revertir' },
    });
    assert.equal(fallo.status, 503);
    const [trasFallo] = await db.query(`SELECT estado FROM arando.caso_alerta WHERE id=$1`, {
      bind: [id7],
      type: QueryTypes.SELECT,
    });
    assert.equal(trasFallo.estado, 'ABIERTA');
    const [sinActuaciones] = await db.query(
      'SELECT count(*)::int AS total FROM arando.actuacion_caso WHERE caso_id=$1',
      { bind: [id7], type: QueryTypes.SELECT },
    );
    assert.equal(sinActuaciones.total, 0);
    await db.query('DROP TRIGGER fallar_actuacion_caso_test ON arando.actuacion_caso');
    await db.query('DROP FUNCTION arando.fallar_actuacion_caso_test()');

    // El caso legado aparece con historial vacío. Cerrar y recibir una ausencia nueva conserva ambos expedientes.
    const legado = await pedir(ruta(id9));
    assert.equal(legado.status, 200);
    assert.deepEqual((await legado.json()).historial, []);
    assert.equal(
      (
        await pedir(`${ruta(id9)}/cierre`, {
          metodo: 'POST',
          cuerpo: { motivo: 'Revisión histórica terminada' },
        })
      ).status,
      201,
    );
    const cerradoAnterior = await (await pedir(ruta(id9))).json();
    assert.equal(cerradoAnterior.ausencias_efectivas, 2);
    assert.equal(cerradoAnterior.nivel_actual, 'AMARILLA');
    assert.equal(cerradoAnterior.fecha_cierre, cerradoAnterior.historial[0].fecha_registro);
    await recibirEnvio(db, UID_KOBO_PILOTO, nuevoEnvio('z1_aula_10', 12, 4912), destinatarios);
    assert.deepEqual(await (await pedir(ruta(id9))).json(), cerradoAnterior);
    const despues = await ids();
    assert.equal(despues.filter((fila) => fila.codigo === 'z1_aula_10_2').length, 2);
    const activos9 = await pedir('/api/casos?estado=ABIERTA');
    const nuevos = (await activos9.json()).filter(
      (caso) => caso.codigo_estudiante === 'z1_aula_10_2',
    );
    assert.equal(nuevos.length, 1);
    assert.notEqual(nuevos[0].id, id9);

    // Para un mismo caso, solicitudes concurrentes no pierden eventos de historial.
    const paralelos = await Promise.all(
      Array.from({ length: 4 }, (_, i) =>
        pedir(`${ruta(id7)}/seguimientos`, {
          metodo: 'POST',
          cuerpo: { accion: `Concurrente ${i}` },
        }),
      ),
    );
    assert.ok(paralelos.every((r) => r.status === 201));
    const final7 = await (await pedir(ruta(id7))).json();
    assert.equal(final7.historial.length, 4);
    assert.equal(new Set(final7.historial.map((a) => a.id)).size, 4);
    const cerrar = () =>
      pedir(`${ruta(id7)}/cierre`, { metodo: 'POST', cuerpo: { motivo: 'Gestión concluida' } });
    const cierres = await Promise.all([cerrar(), cerrar()]);
    assert.deepEqual(cierres.map((respuesta) => respuesta.status).sort(), [201, 409]);
    const finalCerrado = await (await pedir(ruta(id7))).json();
    assert.equal(finalCerrado.historial.length, 5);
    assert.equal(finalCerrado.historial.at(-1).tipo, 'CIERRE');
    assert.equal((await pedir('/api/casos?antes=' + id7)).status, 200);
  } finally {
    if (servidor.listening) await new Promise((resolve) => servidor.close(resolve));
    await cerrarBase();
    await db.close();
  }
});
