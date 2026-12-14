import Sequelize from 'sequelize';

const { QueryTypes, Transaction } = Sequelize;
const CAMPOS_CASO = `c.id, e.codigo AS codigo_estudiante, c.estado, c.nivel_actual,
                     c.ausencias_efectivas, COALESCE(NULLIF(btrim(e.punto_focal), ''), NULLIF(btrim(h.punto_focal), '')) AS punto_focal, c.fecha_apertura, c.fecha_actualizacion, c.fecha_cierre`;
const CAMPOS_ACTUACION =
  'id, caso_id, tipo, responsable, accion, observaciones, motivo, fecha_registro';

export function repositorioCasos(db) {
  const consultar = (sql, bind, transaction) =>
    db.query(sql, { type: QueryTypes.SELECT, bind, transaction });

  async function obtenerCaso(id, transaction) {
    const [caso] = await consultar(
      `SELECT ${CAMPOS_CASO}
       FROM arando.caso_alerta c JOIN arando.estudiante e ON e.id = c.estudiante_id
       LEFT JOIN arando.habilitacion_simat h ON h.estudiante_id = e.id
       WHERE c.id = $id`,
      { id },
      transaction,
    );
    return caso;
  }

  return {
    listarCasos(filtros) {
      return consultar(
        `SELECT ${CAMPOS_CASO}
         FROM arando.caso_alerta c JOIN arando.estudiante e ON e.id = c.estudiante_id
       LEFT JOIN arando.habilitacion_simat h ON h.estudiante_id = e.id
         WHERE ($estado::text IS NULL OR c.estado = $estado)
           AND ($antes::bigint IS NULL OR c.id < $antes)
         ORDER BY c.id DESC LIMIT 50`,
        filtros,
      );
    },

    detallarCaso(id) {
      return db.transaction(
        { isolationLevel: Transaction.ISOLATION_LEVELS.REPEATABLE_READ, readOnly: true },
        async (transaction) => {
          const caso = await obtenerCaso(id, transaction);
          if (!caso) return null;
          const historial = await consultar(
            `SELECT ${CAMPOS_ACTUACION} FROM arando.actuacion_caso WHERE caso_id = $id ORDER BY id`,
            { id },
            transaction,
          );
          return { ...caso, historial };
        },
      );
    },

    enTransaccion(operacion) {
      return db.transaction(
        { isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED },
        operacion,
      );
    },

    async bloquearCaso(id, transaction) {
      // Recepción y revalidación también bloquean al estudiante antes que el caso.
      const [estudiante] = await consultar(
        `SELECT e.id FROM arando.estudiante e JOIN arando.caso_alerta c ON c.estudiante_id = e.id
         WHERE c.id = $id FOR UPDATE OF e`,
        { id },
        transaction,
      );
      if (!estudiante) return null;
      const [caso] = await consultar(
        'SELECT estado FROM arando.caso_alerta WHERE id = $id AND estudiante_id = $estudiante FOR UPDATE',
        { id, estudiante: estudiante.id },
        transaction,
      );
      return caso;
    },

    async actualizarEstado(id, estado, transaction) {
      await consultar(
        `UPDATE arando.caso_alerta SET estado = $estado::text, fecha_actualizacion = statement_timestamp(),
         fecha_cierre = CASE WHEN $estado::text = 'CERRADA' THEN statement_timestamp() ELSE NULL END
         WHERE id = $id RETURNING id`,
        { id, estado },
        transaction,
      );
      return obtenerCaso(id, transaction);
    },

    async insertarActuacion(id, datos, operador, transaction) {
      const [actuacion] = await consultar(
        `INSERT INTO arando.actuacion_caso
           (caso_id, tipo, responsable, accion, observaciones, motivo, fecha_registro)
         SELECT id, $tipo, $operador, $accion, $observaciones, $motivo, fecha_actualizacion
         FROM arando.caso_alerta WHERE id = $id
         ON CONFLICT (caso_id) WHERE tipo = 'CIERRE' DO NOTHING
         RETURNING ${CAMPOS_ACTUACION}`,
        { id, ...datos, operador },
        transaction,
      );
      return actuacion;
    },
  };
}
