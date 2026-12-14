import Sequelize from 'sequelize';
const { Op, Transaction } = Sequelize;
export function vigencia(fecha) {
  return {
    fecha_inicio: { [Op.lte]: fecha },
    [Op.or]: [{ fecha_fin: null }, { fecha_fin: { [Op.gte]: fecha } }],
  };
}
export const matriculaVigente = (fecha) => ({ estado: 'EN_CURSO', ...vigencia(fecha) });
export function leerInstantanea(db, consultar) {
  return db.transaction(
    { isolationLevel: Transaction.ISOLATION_LEVELS.REPEATABLE_READ },
    consultar,
  );
}
export const incluirGrupo = {
  association: 'grupo',
  include: [{ association: 'aula', include: ['institucion'] }, 'clei'],
};
