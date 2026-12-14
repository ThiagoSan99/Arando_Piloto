import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { setTimeout as esperar } from 'node:timers/promises';
import { QueryTypes } from 'sequelize';
import { crearPostgresTemporal } from './postgres-temporal.js';
import { prepararDemo, UID_KOBO_PILOTO as uid } from '../../scripts/preparar-demo.js';
import { abrirBase } from '../../src/db/conexion.js';
import { recibirEnvio } from '../../src/modules/asistencia/recepcion.js';
import { sincronizar } from '../../src/integrations/sincronizacion.js';
import { crearAplicacion } from '../../src/app.js';
import plantilla from '../../datos/demo/envio.json' with { type: 'json' };

const destinatarios = ['uno@example.invalid', 'dos@example.invalid', 'uno@example.invalid'];
const pregunta = 'asistencia_z1_aula_6_2';

function nuevoEnvio(id, dia) {
  return {
    ...plantilla,
    _id: id,
    _uuid: randomUUID(),
    fecha: '2026-01-' + String(dia).padStart(2, '0'),
  };
}

async function conteos(db) {
  const [fila] = await db.query(
    `SELECT
    (SELECT count(*)::int FROM arando.sesion) AS sesiones,
    (SELECT count(*)::int FROM arando.asistencia) AS marcas,
    (SELECT count(*)::int FROM arando.importacion_kobo) AS recibos,
    (SELECT count(*)::int FROM arando.detalle_kobo) AS detalles,
    (SELECT count(*)::int FROM arando.caso_alerta) AS casos,
    (SELECT count(*)::int FROM arando.notificacion_ausencia) AS avisos`,
    { type: QueryTypes.SELECT },
  );
  return fila;
}

async function recibirSimultaneamente(db, envio) {
  // Ambas transacciones deben estar en espera antes de soltar el bloqueo del recibo.
  const bloqueo = await db.transaction();
  let resultados;
  try {
    await db.query('SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))', {
      bind: [uid, String(envio._id)],
      transaction: bloqueo,
    });
    resultados = Promise.allSettled([
      recibirEnvio(db, uid, envio, destinatarios),
      recibirEnvio(db, uid, envio, destinatarios),
    ]);
    const limite = Date.now() + 8000;
    for (;;) {
      const [fila] = await db.query(
        `SELECT count(*)::int AS esperando FROM pg_locks espera
        JOIN pg_locks propio USING (locktype, database, classid, objid, objsubid)
        WHERE propio.pid=pg_backend_pid() AND propio.granted AND propio.locktype='advisory' AND NOT espera.granted`,
        { type: QueryTypes.SELECT, transaction: bloqueo },
      );
      if (fila.esperando === 2) break;
      assert.ok(Date.now() < limite, 'Dos conexiones deben competir por el mismo recibo');
      await esperar(20);
    }
  } finally {
    await bloqueo.rollback();
    if (resultados) await resultados;
  }
  return (await resultados).map((r) => {
    if (r.status === 'rejected') throw r.reason;
    return r.value;
  });
}

test('recepción del formulario publicado de Zona 1 en PostgreSQL 9.5', async (t) => {
  const { postgres } = await crearPostgresTemporal(t);
  const { db } = abrirBase(postgres);
  const token = randomUUID();
  const gestorToken = randomUUID();
  const operadorToken = randomUUID();
  const { servidor, cerrarBase } = crearAplicacion({
    postgres,
    token,
    gestorToken,
    revalidacion: { token: operadorToken, operador: 'prueba' },
    uidConsulta: uid,
  });
  try {
    await prepararDemo(db, uid);
    await t.test('preparación repetida conserva procedencias previas y fuente SIMAT', async () => {
      await db.query(
        "INSERT INTO arando.carga_simat(anio,huella_archivo) VALUES (2026, repeat('b',64))",
      );
      await db.query(
        "UPDATE arando.estudiante SET punto_focal='YA-EXISTENTE' WHERE codigo='z1_aula_6_1'",
      );
      await db.query("UPDATE arando.estudiante SET punto_focal=NULL WHERE codigo='z1_aula_6_2'");
      await db.query(`INSERT INTO arando.habilitacion_simat(carga_anio,estudiante_id,numero_fuente,zona_reportada,etc,punto_focal)
        SELECT 2026,id,1,1,'QA','SIMAT-EXISTENTE' FROM arando.estudiante WHERE codigo='z1_aula_6_2'`);
      await prepararDemo(db, uid);
      const alumnos = await db.query(
        "SELECT codigo,punto_focal FROM arando.estudiante WHERE codigo IN ('z1_aula_6_1','z1_aula_6_2') ORDER BY codigo",
        { type: QueryTypes.SELECT },
      );
      assert.deepEqual(
        alumnos.map((a) => a.punto_focal),
        ['YA-EXISTENTE', null],
      );
      await db.query('DELETE FROM arando.habilitacion_simat WHERE carga_anio=2026');
      await db.query('DELETE FROM arando.carga_simat WHERE anio=2026');
      await db.query(
        "UPDATE arando.estudiante SET punto_focal=NULL WHERE codigo IN ('z1_aula_6_1','z1_aula_6_2')",
      );
      await prepararDemo(db, uid);
    });
    await db.query(`WITH adicional AS (
      INSERT INTO arando.estudiante(codigo,aula_id,clei_id,estado)
      SELECT 'QA-SIN-PREGUNTA',aula_id,clei_id,'ACTIVO' FROM arando.estudiante WHERE codigo='z1_aula_6_1'
      RETURNING id,aula_id,clei_id)
      INSERT INTO arando.matricula(grupo_id,estudiante_id,fecha_inicio)
      SELECT g.id,e.id,'2026-01-01' FROM adicional e JOIN arando.grupo g USING(aula_id,clei_id)`);
    servidor.listen(0, '127.0.0.1');
    await once(servidor, 'listening');
    const base = 'http://127.0.0.1:' + servidor.address().port;
    const leer = async (ruta, credencial = token) => {
      const r = await fetch(base + ruta, { headers: { Authorization: 'Bearer ' + credencial } });
      assert.equal(r.status, 200);
      return r.json();
    };

    await t.test(
      'dos conexiones importan el mismo envío y otro ID añade solo procedencia',
      async () => {
        const envio = nuevoEnvio(101, 10);
        const par = await recibirSimultaneamente(db, envio);
        assert.deepEqual(par.map((r) => r.estado).sort(), ['CREADA', 'EXISTENTE']);
        assert.equal(par[0].importacion_id, par[1].importacion_id);
        assert.equal(par[0].sesion_id, par[1].sesion_id);
        assert.deepEqual(await conteos(db), {
          sesiones: 1,
          marcas: 2,
          recibos: 1,
          detalles: 2,
          casos: 1,
          avisos: 2,
        });
        const reenvioAntiguo = await recibirEnvio(
          db,
          uid,
          { ...envio, punto_focal: 'legado' },
          destinatarios,
        );
        assert.equal(reenvioAntiguo.estado, 'EXISTENTE');
        const reporte = await leer(
          '/api/reportes/asistencia/sesiones/' + par[0].sesion_id,
          gestorToken,
        );
        assert.equal(reporte.sesion.institucion, envio.institucion);
        assert.notEqual(reporte.marcas[0].punto_focal, reporte.marcas[1].punto_focal);
        const alumno = await leer('/api/estudiantes/z1_aula_6_2/contexto?fecha=2026-01-10');
        assert.equal(
          alumno.punto_focal,
          reporte.marcas.find((m) => m.estudiante === 'z1_aula_6_2').punto_focal,
        );
        const casos = await leer('/api/casos', operadorToken);
        assert.equal(casos[0].punto_focal, alumno.punto_focal);
        const copia = { ...envio, _id: 102, _uuid: randomUUID() };
        const otro = await recibirEnvio(db, uid, copia, destinatarios);
        assert.equal(otro.sesion_id, par[0].sesion_id);
        assert.notEqual(otro.importacion_id, par[0].importacion_id);
        assert.deepEqual(await conteos(db), {
          sesiones: 1,
          marcas: 2,
          recibos: 2,
          detalles: 4,
          casos: 1,
          avisos: 2,
        });
        const antes = await conteos(db);
        await assert.rejects(
          recibirEnvio(db, uid, { ...envio, [pregunta]: 'PRESENTE' }, destinatarios),
          /otra respuesta/,
        );
        await assert.rejects(
          recibirEnvio(db, uid, { ...copia, _id: 103, [pregunta]: 'PRESENTE' }, destinatarios),
          /contradice/,
        );
        assert.deepEqual(await conteos(db), antes);
        const recibos = await leer('/api/kobo/envios');
        assert.deepEqual(
          recibos.map((r) => [r.envio_id, r.presentes, r.ausentes]),
          [
            ['102', 1, 1],
            ['101', 1, 1],
          ],
        );
        const fuera = await leer('/api/estudiantes/QA-SIN-PREGUNTA/riesgo');
        assert.equal(fuera.marcas, '0');
        assert.equal(fuera.ausencias_efectivas, '0');
        const [riesgo] = await db.query(
          'SELECT marcas,ausencias_efectivas,nivel_riesgo FROM arando.v_indicadores_estudiante WHERE codigo=$1',
          { bind: ['z1_aula_6_2'], type: QueryTypes.SELECT },
        );
        assert.deepEqual(riesgo, {
          marcas: '1',
          ausencias_efectivas: '1',
          nivel_riesgo: 'TEMPRANA',
        });
      },
    );

    await t.test('una matrícula vencida y un fallo tardío revierten el lote completo', async () => {
      const antes = await conteos(db);
      const matricula = `UPDATE arando.matricula SET fecha_fin=$1 WHERE estudiante_id=(SELECT id FROM arando.estudiante WHERE codigo='z1_aula_6_2')`;
      await db.query(matricula, { bind: ['2026-01-11'] });
      try {
        await assert.rejects(
          recibirEnvio(db, uid, nuevoEnvio(201, 12), destinatarios),
          /matrícula vigente/,
        );
      } finally {
        await db.query(matricula, { bind: [null] });
      }
      assert.deepEqual(await conteos(db), antes);
      // Fuerza un fallo al escribir el segundo detalle, después de guardar sesión, marcas, caso y avisos.
      await db.query(
        "ALTER TABLE arando.detalle_kobo ADD CONSTRAINT rechazo_de_prueba CHECK (campo_formulario <> 'asistencia_z1_aula_6_2') NOT VALID",
      );
      try {
        await assert.rejects(
          recibirEnvio(db, uid, nuevoEnvio(202, 12), destinatarios),
          (error) => error.original?.constraint === 'rechazo_de_prueba',
        );
      } finally {
        await db.query('ALTER TABLE arando.detalle_kobo DROP CONSTRAINT rechazo_de_prueba');
      }
      assert.deepEqual(await conteos(db), antes);
      const [caso] = await db.query(
        'SELECT nivel_actual,ausencias_efectivas FROM arando.caso_alerta',
        { type: QueryTypes.SELECT },
      );
      assert.deepEqual(caso, { nivel_actual: 'TEMPRANA', ausencias_efectivas: 1 });
    });

    await t.test(
      'el formulario inactivo y la asignación vencida impiden registrar la clase',
      async () => {
        const antes = await conteos(db);
        const envio = nuevoEnvio(203, 12);
        const clave = uid + '/' + envio.aula;
        const activar = 'UPDATE arando.formulario_kobo SET activo=$1 WHERE uid=$2';
        await db.query(activar, { bind: [false, clave] });
        try {
          await assert.rejects(
            recibirEnvio(db, uid, envio, destinatarios),
            /configuración grupal activa/,
          );
        } finally {
          await db.query(activar, { bind: [true, clave] });
        }
        const ajustarVigencia = `UPDATE arando.asignacion_docente SET fecha_fin=$1
        WHERE grupo_docente_id=(SELECT grupo_docente_id FROM arando.formulario_kobo WHERE uid=$2)`;
        await db.query(ajustarVigencia, { bind: ['2026-01-11', clave] });
        try {
          await assert.rejects(recibirEnvio(db, uid, envio, destinatarios), /asignación docente/);
        } finally {
          await db.query(ajustarVigencia, { bind: [null, clave] });
        }
        assert.deepEqual(await conteos(db), antes);
      },
    );

    await t.test(
      'el ciclo paginado continúa tras un rechazo y reconoce los envíos al repetirlo',
      async () => {
        const entrada = nuevoEnvio(301, 13);
        const segunda = nuevoEnvio(303, 14);
        const kobo = {
          uid,
          token: 'prueba',
          baseUrl: 'https://kobo.example.invalid',
          fetchImpl: async (url) => {
            const siguiente = new URL(url);
            siguiente.searchParams.set('start', '2');
            const pagina = new URL(url).searchParams.has('start')
              ? { results: [segunda], next: null }
              : {
                  results: [entrada, { ...entrada, _id: 302, [pregunta]: '' }],
                  next: siguiente.href,
                };
            return { status: 200, json: async () => pagina };
          },
        };
        assert.deepEqual(await sincronizar(db, kobo, destinatarios), {
          creadas: 2,
          existentes: 0,
          rechazados: 1,
        });
        const antes = await conteos(db);
        assert.deepEqual(await sincronizar(db, kobo, destinatarios), {
          creadas: 0,
          existentes: 2,
          rechazados: 1,
        });
        assert.deepEqual(await conteos(db), antes);
        const recibos = await leer('/api/kobo/envios');
        assert.deepEqual(
          recibos.slice(0, 2).map((r) => r.envio_id),
          ['303', '301'],
        );
        assert.ok(!recibos.some((r) => r.envio_id === '302'));
      },
    );

    await t.test(
      'usa el CLEI del grupo autorizado y admite reenvíos tras cambiar el código',
      async () => {
        await db.query("UPDATE arando.clei SET codigo='QA-CLEI-REAL' WHERE codigo='DEMO-Z1'");
        try {
          const envio = nuevoEnvio(601, 16);
          assert.equal((await recibirEnvio(db, uid, envio)).estado, 'CREADA');
          assert.equal((await recibirEnvio(db, uid, envio)).estado, 'EXISTENTE');
        } finally {
          await db.query("UPDATE arando.clei SET codigo='DEMO-Z1' WHERE codigo='QA-CLEI-REAL'");
        }
      },
    );

    await t.test(
      'cuatro ausencias actualizan un caso y dejan cuatro avisos por destinatario',
      async () => {
        const baseEnvio = {
          ...plantilla,
          aula: 'z1_aula_7',
          asistencia_z1_aula_7_1: 'PRESENTE',
          asistencia_z1_aula_7_2: 'AUSENTE',
        };
        delete baseEnvio.asistencia_z1_aula_6_1;
        delete baseEnvio.asistencia_z1_aula_6_2;
        const niveles = ['TEMPRANA', 'AMARILLA', 'ROJA', 'ROJA'];
        for (const [indice, nivel] of niveles.entries()) {
          const envio = {
            ...baseEnvio,
            _id: 400 + indice,
            _uuid: randomUUID(),
            fecha: '2026-01-' + (20 + indice),
          };
          await recibirEnvio(db, uid, envio, destinatarios);
          const riesgo = await leer('/api/estudiantes/z1_aula_7_2/riesgo');
          assert.equal(riesgo.nivel_riesgo, nivel);
          assert.equal(riesgo.ausencias_efectivas, String(indice + 1));
        }
        const casos = await db.query(
          `SELECT c.id,c.estado,c.nivel_actual,c.ausencias_efectivas FROM arando.caso_alerta c
        JOIN arando.estudiante e ON e.id=c.estudiante_id WHERE e.codigo='z1_aula_7_2'`,
          { type: QueryTypes.SELECT },
        );
        assert.equal(casos.length, 1);
        assert.equal(casos[0].estado, 'ABIERTA');
        assert.equal(casos[0].nivel_actual, 'ROJA');
        assert.equal(casos[0].ausencias_efectivas, 4);
        const avisos = await db.query(
          `SELECT destinatario,count(DISTINCT asistencia_id)::int AS faltas FROM arando.notificacion_ausencia
        WHERE caso_id=$1 AND estado='PENDIENTE' GROUP BY destinatario ORDER BY destinatario`,
          { bind: [casos[0].id], type: QueryTypes.SELECT },
        );
        assert.deepEqual(avisos, [
          { destinatario: 'dos@example.invalid', faltas: 4 },
          { destinatario: 'uno@example.invalid', faltas: 4 },
        ]);
      },
    );

    await t.test(
      'el CLEI 5 reconoce varias sesiones hasta 8 horas y revierte el exceso',
      async () => {
        const cambiarClei = 'UPDATE arando.clei SET codigo=$1 WHERE codigo=$2';
        await db.query(cambiarClei, { bind: ['CLEI 5', 'DEMO-Z1'] });
        try {
          const [programada] = await db.query(
            `INSERT INTO arando.sesion(grupo_docente_id,grupo_id,asignacion_id,fecha,hora_inicio,hora_fin,estado)
           SELECT gd.id,gd.grupo_id,ad.id,date '2026-02-09',time '08:00',time '12:30','PROGRAMADA'
           FROM arando.formulario_kobo f JOIN arando.grupo_docente gd ON gd.id=f.grupo_docente_id
           JOIN arando.asignacion_docente ad ON ad.grupo_docente_id=gd.id AND ad.activa
           WHERE f.uid=$1 RETURNING id`,
            { bind: [uid + '/' + plantilla.aula], type: QueryTypes.SELECT },
          );
          const envioFebrero = (id, dia, fin) => ({
            ...nuevoEnvio(id, dia),
            fecha: `2026-02-${dia}`,
            hora_inicio: 'h0480',
            hora_fin: fin,
            [pregunta]: 'PRESENTE',
          });
          const primera = envioFebrero(701, '09', 'h0750');
          const segunda = envioFebrero(702, '12', 'h0690');
          const confirmada = await recibirEnvio(db, uid, primera, destinatarios);
          assert.equal(confirmada.sesion_id, programada.id);
          assert.equal(confirmada.estado, 'CREADA');
          const recibida = await recibirEnvio(db, uid, segunda, destinatarios);
          assert.equal(recibida.estado, 'CREADA');

          const [marca] = await db.query(
            `SELECT s.estado, a.matricula_id FROM arando.sesion s
           JOIN arando.asistencia a ON a.sesion_id=s.id WHERE s.id=$1 LIMIT 1`,
            { bind: [programada.id], type: QueryTypes.SELECT },
          );
          assert.equal(marca.estado, 'REALIZADA');
          const horas = await leer('/api/matriculas/' + marca.matricula_id + '/horas');
          assert.equal(horas.horas_maximas_semanales, 8);
          const semana = horas.semanas.find((fila) => fila.semana_inicio === '2026-02-09');
          assert.equal(semana.horas_programadas, '8');
          assert.equal(semana.horas_cumplidas, '8');

          const antes = await conteos(db);
          const repetida = await recibirEnvio(db, uid, segunda, destinatarios);
          assert.equal(repetida.estado, 'EXISTENTE');
          assert.equal(repetida.importacion_id, recibida.importacion_id);
          assert.equal(repetida.sesion_id, recibida.sesion_id);
          assert.deepEqual(await conteos(db), antes);
          await assert.rejects(
            recibirEnvio(db, uid, envioFebrero(703, '15', 'h0481'), destinatarios),
            /límite semanal/,
          );
          assert.deepEqual(await conteos(db), antes);
        } finally {
          await db.query(cambiarClei, { bind: ['DEMO-Z1', 'CLEI 5'] });
        }
      },
    );

    await t.test(
      'el ciclo Kobo rechaza respuestas institucionales inválidas y continúa con la válida',
      async () => {
        const campoNuevo = 'codigo_institucion_001_001';
        const campoObsoleto = 'codigo_institucion_001';
        const prepararEnvio = (id, dia) => {
          const envio = {
            ...nuevoEnvio(id, dia),
            fecha: `2026-03-${String(dia).padStart(2, '0')}`,
          };
          delete envio[campoNuevo];
          delete envio[campoObsoleto];
          return envio;
        };
        const negativa = prepararEnvio(8801, 2);
        negativa[campoNuevo] = 'INST-PRUEBA-002';
        const ausente = prepararEnvio(8802, 3);
        const obsoleta = prepararEnvio(8803, 4);
        obsoleta[campoObsoleto] = 'INST-PRUEBA-001';
        const valida = prepararEnvio(8804, 5);
        valida[campoNuevo] = 'INST-PRUEBA-001';
        const antes = await conteos(db);
        const kobo = {
          uid,
          token: 'prueba',
          baseUrl: 'https://kobo.example.invalid',
          fetchImpl: async () => ({
            status: 200,
            json: async () => ({ results: [negativa, ausente, obsoleta, valida], next: null }),
          }),
        };

        assert.deepEqual(await sincronizar(db, kobo, destinatarios), {
          creadas: 1,
          existentes: 0,
          rechazados: 3,
        });
        const despues = await conteos(db);
        assert.deepEqual(despues, {
          sesiones: antes.sesiones + 1,
          marcas: antes.marcas + 2,
          recibos: antes.recibos + 1,
          detalles: antes.detalles + 2,
          casos: antes.casos,
          avisos: antes.avisos + 2,
        });
        const recibos = await db.query(
          'SELECT envio_id FROM arando.importacion_kobo WHERE envio_id = ANY($1::bigint[]) ORDER BY envio_id',
          { bind: [[8801, 8802, 8803, 8804]], type: QueryTypes.SELECT },
        );
        assert.deepEqual(
          recibos.map((recibo) => recibo.envio_id),
          ['8804'],
        );
      },
    );
  } finally {
    if (servidor.listening) await new Promise((resolve) => servidor.close(resolve));
    await cerrarBase();
    await db.close();
  }
});
