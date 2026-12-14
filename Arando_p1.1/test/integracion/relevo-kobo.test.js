import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { QueryTypes } from 'sequelize';
import { prepararDemo, UID_DEMO, UID_KOBO_PILOTO } from '../../scripts/preparar-demo.js';
import { abrirBase } from '../../src/db/conexion.js';
import { recibirEnvio } from '../../src/modules/asistencia/recepcion.js';
import plantilla from '../../datos/demo/envio.json' with { type: 'json' };
import { crearPostgresTemporal } from './postgres-temporal.js';

const anterior = 'ajALNif5LjuRGAP8jo2run';
const nuevo = 'aofCKP5PkJKQ9Zoio73iGq';
const migracion = fileURLToPath(new URL('../../db/007_relevo_kobo_z1.sql', import.meta.url));
const consultaEnvios = new URL('../../db/consultar_envios_kobo.sql', import.meta.url);

function envio(id, fecha) {
  return { ...plantilla, _id: id, _uuid: randomUUID(), fecha };
}

function mapa(filas) {
  return filas.map((fila) => [
    fila.uid.split('/')[1],
    fila.grupo_docente_id,
    fila.formato,
    fila.campo,
    fila.estudiante_id,
  ]);
}

test('007 releva los formularios Kobo de Zona 1 y conserva los recibos anteriores en PostgreSQL 9.5', async (t) => {
  const { postgres, archivoSQL } = await crearPostgresTemporal(t);
  const { db } = abrirBase(postgres);
  const migrar = () => archivoSQL(migracion);
  const consultar = (sql, bind = []) => db.query(sql, { bind, type: QueryTypes.SELECT });
  const configuracion = (uid) =>
    consultar(
      `SELECT f.uid, f.grupo_docente_id, f.formato, f.activo, f.fecha_creacion, f.fecha_actualizacion,
              k.campo, k.estudiante_id
       FROM arando.formulario_kobo f LEFT JOIN arando.campo_asistencia_kobo k ON k.formulario_uid=f.uid
       WHERE f.uid LIKE $1 ORDER BY f.uid, k.campo`,
      [uid + '/%'],
    );
  const historial = () =>
    consultar(
      `SELECT row_to_json(i) AS recibo, row_to_json(k) AS detalle
       FROM arando.importacion_kobo i JOIN arando.detalle_kobo k ON k.importacion_id=i.id
       WHERE i.formulario_uid=$1 ORDER BY i.id, k.asistencia_id`,
      [anterior],
    );
  try {
    await migrar();
    assert.deepEqual(await consultar('SELECT uid FROM arando.formulario_kobo'), []);

    assert.equal(UID_KOBO_PILOTO, nuevo);
    await prepararDemo(db, anterior);
    const reciboViejo = await recibirEnvio(db, anterior, envio(701, '2026-02-02'));
    await recibirEnvio(db, anterior, envio(702, '2026-02-03'));
    const copiaHistorial = await historial();
    const copiaDemo = await configuracion(UID_DEMO);
    const copiaOrigen = await configuracion(anterior);
    assert.equal(copiaHistorial.length, 4);
    assert.equal(new Set(copiaOrigen.map((fila) => fila.uid)).size, 40);
    assert.equal(copiaOrigen.length, 80);

    const aulaOrigen = anterior + '/' + plantilla.aula;
    const aulaDestino = nuevo + '/' + plantilla.aula;
    const campo = 'asistencia_' + plantilla.aula + '_1';
    const renombrarCampo = `UPDATE arando.campo_asistencia_kobo SET campo=$1
                             WHERE formulario_uid=$2 AND campo=$3`;
    await consultar(renombrarCampo, [campo + '_faltante', aulaOrigen, campo]);
    await assert.rejects(migrar(), (error) => /origen de Kobo Zona 1/.test(error.stderr));
    assert.deepEqual(await configuracion(nuevo), []);
    assert.ok((await configuracion(anterior)).every((fila) => fila.activo));
    await consultar(renombrarCampo, [campo, aulaOrigen, campo + '_faltante']);

    await consultar(
      `INSERT INTO arando.formulario_kobo (uid, grupo_docente_id, formato, activo)
       SELECT $1, grupo_docente_id, formato, true FROM arando.formulario_kobo WHERE uid=$2`,
      [aulaDestino, aulaOrigen],
    );
    const copiaParcial = await configuracion(nuevo);
    await assert.rejects(migrar(), (error) => /destino de Kobo Zona 1/.test(error.stderr));
    assert.deepEqual(await configuracion(nuevo), copiaParcial);
    assert.deepEqual(await configuracion(anterior), copiaOrigen);
    await consultar('DELETE FROM arando.formulario_kobo WHERE uid=$1', [aulaDestino]);

    await migrar();
    const origenMigrado = await configuracion(anterior);
    const destinoMigrado = await configuracion(nuevo);
    assert.ok(origenMigrado.every((fila) => !fila.activo));
    assert.ok(destinoMigrado.every((fila) => fila.activo));
    assert.deepEqual(mapa(origenMigrado), mapa(copiaOrigen));
    assert.deepEqual(mapa(destinoMigrado), mapa(copiaOrigen));
    assert.deepEqual(await configuracion(UID_DEMO), copiaDemo);
    assert.deepEqual(await historial(), copiaHistorial);

    await migrar();
    assert.deepEqual(await configuracion(anterior), origenMigrado);
    assert.deepEqual(await configuracion(nuevo), destinoMigrado);
    assert.deepEqual(await historial(), copiaHistorial);

    const respuesta = envio(701, '2026-02-04');
    const reciboNuevo = await recibirEnvio(db, nuevo, respuesta);
    assert.equal(reciboNuevo.estado, 'CREADA');
    assert.notEqual(reciboNuevo.importacion_id, reciboViejo.importacion_id);
    await assert.rejects(
      recibirEnvio(db, anterior, envio(703, '2026-02-05')),
      /configuración grupal activa/,
    );
    assert.deepEqual(await historial(), copiaHistorial);
    const filas = await consultar(await readFile(consultaEnvios, 'utf8'));
    assert.deepEqual(
      filas.map((fila) => [fila.uid_formulario, fila.envio_kobo]),
      [
        [nuevo, '701'],
        [anterior, '702'],
        [anterior, '701'],
      ].flatMap((par) => [par, par]),
    );
  } finally {
    await db.close();
  }
});
