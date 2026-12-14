import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { QueryTypes } from 'sequelize';
import { crearAplicacion } from '../../src/app.js';
import { abrirBase } from '../../src/db/conexion.js';
import { crearPostgresTemporal } from './postgres-temporal.js';

const fixture = fileURLToPath(new URL('./horas-legado.sql', import.meta.url));

test('horas presenciales por matrícula y restricciones de programación en PostgreSQL 9.5', async (t) => {
  const { postgres } = await crearPostgresTemporal(t, {
    antesDeHoras: ({ archivoSQL }) => archivoSQL(fixture),
  });
  const { db } = abrirBase(postgres);
  const consultar = (sql, bind) => db.query(sql, { type: QueryTypes.SELECT, bind });
  const token = randomUUID();
  const { servidor, cerrarBase } = crearAplicacion({ token, postgres });
  try {
    servidor.listen(0, '127.0.0.1');
    await once(servidor, 'listening');
    const base = `http://127.0.0.1:${servidor.address().port}`;
    const cabeceras = { Authorization: `Bearer ${token}` };
    async function leerHoras(id) {
      const respuesta = await fetch(`${base}/api/matriculas/${id}/horas`, { headers: cabeceras });
      assert.equal(respuesta.status, 200);
      return respuesta.json();
    }
    await t.test(
      'migra códigos conocidos y conserva las metas autónomas e históricas',
      async () => {
        const campos = `codigo, horas_presenciales_requeridas,
                      horas_presenciales_maximas_semanales, horas_autonomas_requeridas`;
        const ciclos = await consultar(`SELECT ${campos} FROM arando.clei ORDER BY id`);
        assert.deepEqual(ciclos.map(Object.values), [
          ['CLEI 01', 400, 17, 30],
          ['clei-ii', 400, 17, 0],
          ['CLEI_3', 400, 17, 0],
          ['IV', 400, 17, 0],
          ['05', 220, 8, 21],
          ['clei.vi', 220, 8, 0],
          ['DEMO-Z1', 400, 17, 0],
          ['LEGADO-IV', 35, null, 12],
        ]);
        const [nuevo] = await consultar(
          `INSERT INTO arando.clei(id,codigo,nombre) VALUES (9,'CLEI VI','Otro ciclo') RETURNING ${campos}`,
        );
        assert.deepEqual(Object.values(nuevo), ['CLEI VI', 220, 8, 0]);
      },
    );
    await t.test(
      'mide el avance real, respeta vigencias y señala faltantes al cerrar',
      async () => {
        const horas = await leerHoras(1);
        assert.equal(horas.horas_requeridas, 400);
        assert.equal(horas.horas_maximas_semanales, 17);
        assert.equal(horas.horas_registradas, '19.25');
        assert.equal(horas.horas_cumplidas, '17.25');
        assert.equal(horas.horas_pendientes, '382.75');
        assert.equal(horas.horas_excedentes, '2');
        assert.equal(horas.porcentaje_cumplimiento, '4.31');
        assert.equal(horas.cumple_horas, false);
        assert.equal(horas.matricula_finalizada, true);
        assert.equal(horas.meta_pendiente_al_cierre, true);
        assert.deepEqual(horas.semanas[0], {
          semana_inicio: '2024-01-01',
          semana_fin: '2024-01-07',
          semana_cerrada: true,
          horas_programadas: '19',
          horas_registradas: '19',
          horas_cumplidas: '17',
          horas_faltantes: '0',
          alerta_semanal: false,
          horas_excedentes: '2',
          horas_disponibles: '0',
          sesiones_con_marca: '3',
          sesiones_presentes: '2',
          sesiones_revalidadas: '1',
          ausencias_efectivas: '0',
        });
        assert.deepEqual(
          horas.semanas.map((semana) => [
            semana.semana_inicio,
            semana.horas_programadas,
            semana.horas_cumplidas,
            semana.horas_faltantes,
            semana.alerta_semanal,
          ]),
          [
            ['2024-01-01', '19', '17', '0', false],
            ['2024-01-08', '6.25', '0.25', '6', true],
            ['2024-01-15', '2', '0', '2', true],
            ['2024-01-22', '0', '0', '0', false],
          ],
        );
        assert.equal(horas.semanas[1].ausencias_efectivas, '1');
        assert.equal(horas.semanas[2].sesiones_con_marca, '0');

        const quinto = await leerHoras(2);
        assert.equal(quinto.horas_maximas_semanales, 8);
        assert.equal(quinto.horas_requeridas, 220);
        assert.equal(quinto.horas_registradas, '10.5');
        assert.equal(quinto.horas_cumplidas, '9.5');
        assert.equal(quinto.semanas[0].horas_programadas, '9');
        assert.equal(quinto.semanas[1].horas_cumplidas, '1.5');

        const historico = await leerHoras(3);
        assert.equal(historico.horas_maximas_semanales, null);
        assert.equal(historico.horas_requeridas, 35);
        assert.equal(historico.horas_cumplidas, '5');
        assert.equal(historico.semanas[0].horas_faltantes, null);

        const sinMarcas = await leerHoras(4);
        assert.equal(sinMarcas.horas_cumplidas, '0');
        assert.equal(sinMarcas.horas_pendientes, '220');
        assert.equal(sinMarcas.meta_pendiente_al_cierre, true);
        assert.equal(sinMarcas.semanas[0].horas_programadas, '0');

        const metaCumplida = await leerHoras(5);
        assert.equal(metaCumplida.horas_cumplidas, '224');
        assert.equal(metaCumplida.horas_pendientes, '0');
        assert.equal(metaCumplida.cumple_horas, true);
        assert.equal(metaCumplida.meta_pendiente_al_cierre, false);
      },
    );
    await t.test(
      'la programación vigente genera faltantes sin abrir una alerta antes del cierre',
      async () => {
        await db.query(`
        INSERT INTO arando.estudiante(id,codigo) VALUES (6,'QA-HORAS-6');
        INSERT INTO arando.matricula(id,grupo_id,estudiante_id,fecha_inicio)
        VALUES (6,5,6,date_trunc('week',now() AT TIME ZONE 'America/Bogota')::date);
        INSERT INTO arando.sesion (grupo_id,grupo_docente_id,fecha,hora_inicio,hora_fin,estado)
        VALUES (5,5,date_trunc('week',now() AT TIME ZONE 'America/Bogota')::date + 6,
                '08:00','10:00','PROGRAMADA');
      `);
        const vigente = await leerHoras(6);
        assert.equal(vigente.matricula_finalizada, false);
        assert.equal(vigente.meta_pendiente_al_cierre, false);
        assert.equal(vigente.semanas.length, 1);
        const [semana] = vigente.semanas;
        assert.equal(semana.semana_cerrada, false);
        assert.equal(semana.horas_programadas, '2');
        assert.equal(semana.horas_faltantes, '2');
        assert.equal(semana.alerta_semanal, false);
      },
    );
    await t.test(
      'impide excesos y solapamientos nuevos al escribir de forma concurrente',
      async () => {
        const crearSesion = (fecha, inicio, fin, estado = 'PROGRAMADA') =>
          consultar(
            `INSERT INTO arando.sesion (grupo_id,grupo_docente_id,fecha,hora_inicio,hora_fin,estado)
           VALUES (5,5,$fecha,$inicio,$fin,$estado) RETURNING id`,
            { fecha, inicio, fin, estado },
          );
        const errorDeHorario = (constraint) => (error) =>
          error.original?.code === '23514' && error.original.constraint === constraint;
        const [primera] = await crearSesion('2024-02-05', '08:00', '12:00');
        await assert.rejects(
          crearSesion('2024-02-05', '10:00', '11:00', 'REALIZADA'),
          errorDeHorario('sesion_solapada'),
        );
        const [contigua] = await crearSesion('2024-02-05', '12:00', '16:00', 'REALIZADA');
        await assert.rejects(
          consultar(`UPDATE arando.sesion SET hora_inicio='07:00' WHERE id=$id`, {
            id: primera.id,
          }),
          errorDeHorario('sesion_tope_semanal'),
        );
        await consultar(`UPDATE arando.sesion SET estado='REALIZADA' WHERE id=$id`, {
          id: primera.id,
        });
        await assert.rejects(
          crearSesion('2024-02-11', '08:00', '08:01'),
          errorDeHorario('sesion_tope_semanal'),
        );
        await consultar(`UPDATE arando.sesion SET estado='CANCELADA' WHERE id=$id`, {
          id: contigua.id,
        });
        await crearSesion('2024-02-11', '08:00', '12:00');

        const carreras = await Promise.allSettled([
          crearSesion('2024-02-12', '08:00', '13:00'),
          crearSesion('2024-02-18', '08:00', '13:00'),
        ]);
        assert.equal(carreras.filter((resultado) => resultado.status === 'fulfilled').length, 1);
        assert.ok(
          errorDeHorario('sesion_tope_semanal')(
            carreras.find((r) => r.status === 'rejected').reason,
          ),
        );
        await consultar(
          `INSERT INTO arando.sesion (grupo_id,grupo_docente_id,fecha,hora_inicio,hora_fin,estado)
         VALUES (5,5,'2024-01-07','08:00','17:00','REALIZADA')
         ON CONFLICT (grupo_docente_id,fecha,hora_inicio) DO NOTHING`,
        );
      },
    );
  } finally {
    if (servidor.listening) await new Promise((resolve) => servidor.close(resolve));
    await cerrarBase();
    await db.close();
  }
});
