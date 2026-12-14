import Sequelize from 'sequelize';
export function verificarVistas(db) {
  return db.query(
    'SELECT 1 FROM arando.v_asistencia_realizada, arando.v_indicadores_estudiante, arando.v_horas_matricula LIMIT 0',
    { type: Sequelize.QueryTypes.SELECT },
  );
}
