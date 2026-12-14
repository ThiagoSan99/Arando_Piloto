import { incluirGrupo, vigencia, matriculaVigente, leerInstantanea } from '../../db/consultas.js';
export function repositorioFormularios({ db, modelos }) {
  return {
    contextoFormulario(uid, fecha) {
      return leerInstantanea(db, async (transaction) => {
        const config = await modelos.formulario.findByPk(uid, {
          include: [
            {
              association: 'docencia',
              include: [
                incluirGrupo,
                { association: 'docente', attributes: ['id', 'codigo', 'activo'] },
              ],
            },
          ],
          transaction,
        });
        if (!config) return null;
        const asignada = await modelos.asignacion.findOne({
          where: { grupo_docente_id: config.grupo_docente_id, activa: true, ...vigencia(fecha) },
          transaction,
        });
        const filas = await modelos.campo.findAll({
          where: { formulario_uid: uid },
          include: [
            {
              association: 'estudiante',
              attributes: ['codigo', 'aula_id', 'clei_id', 'punto_focal'],
              include: [
                { association: 'habilitacion_simat', attributes: ['punto_focal'], required: false },
                {
                  association: 'matriculas',
                  required: false,
                  where: { grupo_id: config.docencia.grupo_id, ...matriculaVigente(fecha) },
                  attributes: ['id'],
                },
              ],
            },
          ],
          order: [['campo', 'ASC']],
          transaction,
        });
        return {
          config: config.get({ plain: true }),
          asignacion: asignada?.get({ plain: true }) ?? null,
          filas: filas.map((f) => f.get({ plain: true })),
        };
      });
    },
  };
}
