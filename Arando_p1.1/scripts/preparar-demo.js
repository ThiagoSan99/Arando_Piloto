import catalogo from '../src/modules/asistencia/catalogo-z1.json' with { type: 'json' };
import { QueryTypes } from 'sequelize';
import { abrirBase } from '../src/db/conexion.js';
import { leerConfiguracion } from '../src/config/entorno.js';

export const UID_DEMO = 'DEMO-ARANDO-ASISTENCIA';
export const UID_KOBO_PILOTO = 'aofCKP5PkJKQ9Zoio73iGq';
const nombre = 'Arando · Prueba ficticia de asistencia';

export async function prepararDemo(db, uidKobo = UID_KOBO_PILOTO) {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uidKobo) || uidKobo === UID_DEMO) {
    throw new Error('Configura el UID del activo de Kobo en KOBO_FORM_UID.');
  }
  return db.transaction(async (transaction) => {
    const consultar = (sql, bind = []) =>
      db.query(sql, { transaction, type: QueryTypes.SELECT, bind });

    await consultar('SELECT pg_advisory_xact_lock(hashtext($1))', [UID_DEMO]);

    // Las tablas y columnas proceden exclusivamente de las definiciones de abajo.
    // Si un código ya pertenece a otro contexto, se revierte la preparación entera.
    async function obtener(tabla, clave, atributos = {}) {
      const datos = { ...clave, ...atributos };
      const campos = Object.keys(datos);
      const filtro = Object.keys(clave)
        .map((c, i) => `${c} = $${i + 1}`)
        .join(' AND ');
      const filas = await consultar(
        `SELECT * FROM arando.${tabla} WHERE ${filtro} FOR UPDATE`,
        Object.values(clave),
      );
      if (filas.length) {
        if (filas.length !== 1 || campos.some((c) => filas[0][c] !== datos[c])) {
          throw new Error(`La configuración de prueba en ${tabla} difiere de la esperada.`);
        }
        return filas[0];
      }
      const valores = campos.map((_, i) => '$' + (i + 1)).join(', ');
      const [fila] = await consultar(
        `INSERT INTO arando.${tabla} (${campos.join(', ')}) VALUES (${valores}) RETURNING *`,
        Object.values(datos),
      );
      return fila;
    }

    const proyecto = await obtener('proyecto', { nombre }, { descripcion: UID_DEMO });
    const clei = await obtener(
      'clei',
      { codigo: 'DEMO-Z1' },
      {
        nombre: 'Ciclo ficticio para la prueba zonal',
        activo: true,
        horas_presenciales_requeridas: 400,
        horas_presenciales_maximas_semanales: 17,
      },
    );
    const vigencia = { fecha_inicio: '2026-01-01', fecha_fin: null };
    let matriculados = 0;
    for (const fila of catalogo) {
      const departamento = await obtener('departamento', {
        nombre: 'Prueba · ' + fila.departamento,
      });
      const zona = await obtener('zona', {
        proyecto_id: proyecto.id,
        departamento_id: departamento.id,
        nombre: 'Zona 1 · Prueba ficticia',
      });
      const institucion = await obtener(
        'institucion',
        { codigo_kobo: fila.institucion },
        {
          zona_id: zona.id,
          nombre: 'Prueba · ' + fila.institucion,
          activa: true,
        },
      );
      const aula = await obtener(
        'aula',
        { codigo_kobo: fila.aula },
        {
          institucion_id: institucion.id,
          nombre: 'Prueba · ' + fila.aula,
          activa: true,
        },
      );
      const docente = await obtener(
        'docente',
        { codigo: fila.docente },
        {
          institucion_id: institucion.id,
          nombres: 'Docente',
          apellidos: 'Ficticio',
          activo: true,
        },
      );
      const grupo = await obtener('grupo', { aula_id: aula.id, clei_id: clei.id });
      const docencia = await obtener(
        'grupo_docente',
        { grupo_id: grupo.id, docente_id: docente.id },
        {
          aula_id: aula.id,
          institucion_id: institucion.id,
        },
      );
      await obtener(
        'asignacion_docente',
        { grupo_docente_id: docencia.id, activa: true },
        vigencia,
      );
      const formularios = [UID_DEMO, uidKobo].map((uid) => uid + '/' + fila.aula);
      for (const uid of formularios) {
        await obtener(
          'formulario_kobo',
          { uid },
          { grupo_docente_id: docencia.id, formato: 'GRUPAL_V1', activo: true },
        );
      }
      for (const campo of fila.campos) {
        const codigo = campo.slice('asistencia_'.length);
        const estudiante = await obtener(
          'estudiante',
          { codigo },
          {
            aula_id: aula.id,
            clei_id: clei.id,
            estado: 'ACTIVO',
          },
        );
        // Solo completar la demo cuando no hay procedencia individual ni fuente SIMAT.
        await consultar(
          `UPDATE arando.estudiante e SET punto_focal = $2
           WHERE e.id = $1 AND e.punto_focal IS NULL AND NOT EXISTS (
             SELECT 1 FROM arando.habilitacion_simat h
             WHERE h.estudiante_id = e.id AND NULLIF(btrim(h.punto_focal), '') IS NOT NULL
           ) RETURNING id`,
          [estudiante.id, fila.procedencias[campo]],
        );
        await obtener(
          'matricula',
          { estudiante_id: estudiante.id, estado: 'EN_CURSO' },
          { grupo_id: grupo.id, ...vigencia },
        );
        for (const formulario_uid of formularios) {
          await obtener(
            'campo_asistencia_kobo',
            { formulario_uid, campo },
            { estudiante_id: estudiante.id },
          );
        }
        matriculados++;
      }
      for (const uid of formularios) {
        const mapas = await consultar(
          'SELECT campo FROM arando.campo_asistencia_kobo WHERE formulario_uid = $1',
          [uid],
        );
        if (mapas.length !== fila.campos.length)
          throw new Error('La configuración del aula tiene mapeos adicionales.');
      }
    }
    return {
      uid: UID_DEMO,
      uid_kobo: uidKobo,
      formato: 'GRUPAL_V1',
      aulas: catalogo.length,
      matriculados,
    };
  });
}

if (import.meta.main) {
  try {
    const { db } = abrirBase(leerConfiguracion(process.env).postgres);
    try {
      const resultado = await prepararDemo(db, process.env.KOBO_FORM_UID || UID_KOBO_PILOTO);
      process.stdout.write(JSON.stringify(resultado) + '\n');
    } finally {
      await db.close();
    }
  } catch (error) {
    process.stderr.write(
      'No se pudo preparar la prueba. ' + (error.original?.code || error.name) + '\n',
    );
    process.exitCode = 1;
  }
}
