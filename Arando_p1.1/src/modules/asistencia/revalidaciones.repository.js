import Sequelize from 'sequelize';
import { ErrorHttp } from '../../middlewares/errores.js';

const { QueryTypes, Transaction } = Sequelize;

export function listarAusenciasPendientes(db, antes) {
  return db.query(
    `SELECT a.id AS asistencia_id, e.codigo AS codigo_estudiante, a.sesion_id,
            to_char(s.fecha, 'YYYY-MM-DD') AS fecha, a.matricula_id
     FROM arando.v_asistencia_realizada a
     JOIN arando.estudiante e ON e.id = a.estudiante_id
     JOIN arando.sesion s ON s.id = a.sesion_id
     WHERE a.estado = 'AUSENTE' AND a.matricula_id IS NOT NULL
       AND ($antes::bigint IS NULL OR a.id < $antes)
       AND NOT EXISTS (SELECT 1 FROM arando.revalidacion r WHERE r.asistencia_id = a.id)
     ORDER BY a.id DESC LIMIT 50`,
    { type: QueryTypes.SELECT, bind: { antes } },
  );
}

export function registrarRevalidacion(db, id, decision, operador) {
  return db.transaction(
    { isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED },
    async (transaction) => {
      const consultar = (sql, bind) =>
        db.query(sql, { type: QueryTypes.SELECT, bind, transaction });
      // La recepción bloquea al estudiante antes de actualizar su sesión y sus marcas.
      const [estudiante] = await consultar(
        `SELECT e.id FROM arando.estudiante e
       JOIN arando.asistencia a ON a.estudiante_id = e.id
       WHERE a.id = $id FOR UPDATE OF e`,
        { id },
      );
      if (!estudiante) return null;

      const [asistencia] = await consultar(
        `SELECT a.estado, a.matricula_id, s.estado AS estado_sesion
       FROM arando.asistencia a JOIN arando.sesion s ON s.id = a.sesion_id
       WHERE a.id = $id AND a.estudiante_id = $estudiante
       FOR UPDATE OF a FOR SHARE OF s`,
        { id, estudiante: estudiante.id },
      );
      if (!asistencia) return null;

      const [previa] = await consultar(
        'SELECT 1 FROM arando.revalidacion WHERE asistencia_id = $id LIMIT 1',
        { id },
      );
      if (previa) throw new ErrorHttp(409, 'La asistencia ya tiene una decisión registrada.');

      if (
        asistencia.estado !== 'AUSENTE' ||
        asistencia.estado_sesion !== 'REALIZADA' ||
        asistencia.matricula_id == null
      ) {
        throw new ErrorHttp(422, 'Se requiere una ausencia con matrícula en una sesión realizada.');
      }

      const [registrada] = await consultar(
        `INSERT INTO arando.revalidacion
         (asistencia_id, decision, tipo_autorizador, autorizado_por, registrado_por, motivo, fecha_decision)
       VALUES ($id, $decision, $tipo_autorizador, $autorizado_por, $operador, $motivo,
               (statement_timestamp() AT TIME ZONE 'America/Bogota')::date)
       RETURNING id, asistencia_id, decision, tipo_autorizador, autorizado_por, registrado_por, motivo,
                 to_char(fecha_decision, 'YYYY-MM-DD') AS fecha_decision`,
        { id, ...decision, operador },
      );

      await consultar(
        `UPDATE arando.caso_alerta c
       SET nivel_actual = i.nivel_riesgo, ausencias_efectivas = i.ausencias_efectivas,
           fecha_actualizacion = now()
       FROM arando.v_indicadores_estudiante i
       WHERE c.estudiante_id = $estudiante AND c.estudiante_id = i.estudiante_id
         AND c.estado IN ('ABIERTA', 'EN_SEGUIMIENTO')
       RETURNING c.id`,
        { estudiante: estudiante.id },
      );
      return registrada;
    },
  );
}
