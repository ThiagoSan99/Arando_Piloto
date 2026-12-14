import { incluirGrupo, matriculaVigente, leerInstantanea } from '../../db/consultas.js';
import { camposEstudiante } from './estudiantes.schema.js';
import { QueryTypes } from 'sequelize';
export function repositorioEstudiantes({ db, modelos }) {
  return {
    async riesgo(codigo) {
      const [fila] = await db.query(
        `SELECT v.*, COALESCE(NULLIF(btrim(e.punto_focal), ''), NULLIF(btrim(h.punto_focal), '')) AS punto_focal
         FROM arando.v_indicadores_estudiante v JOIN arando.estudiante e ON e.id = v.estudiante_id
         LEFT JOIN arando.habilitacion_simat h ON h.estudiante_id = e.id WHERE v.codigo = $1`,
        { bind: [codigo], type: QueryTypes.SELECT },
      );
      return fila ?? null;
    },
    contextoEstudiante(codigo, fecha) {
      return leerInstantanea(db, async (transaction) => {
        const persona = await modelos.estudiante.findOne({
          where: { codigo },
          attributes: camposEstudiante,
          include: ['habilitacion_simat'],
          transaction,
        });
        if (!persona) return null;
        const vigente = await modelos.matricula.findOne({
          where: { estudiante_id: persona.id, ...matriculaVigente(fecha) },
          include: [incluirGrupo],
          transaction,
        });
        return {
          persona: persona.get({ plain: true }),
          matricula: vigente?.get({ plain: true }) ?? null,
        };
      });
    },
  };
}
