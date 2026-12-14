import { camposEstudiante, camposRiesgo } from './estudiantes.schema.js';
import { seleccionar } from '../../utils/proyeccion.js';
export function servicioEstudiantes(repo) {
  return {
    async riesgo(codigo) {
      const fila = await repo.riesgo(codigo);
      return fila && seleccionar(fila, camposRiesgo);
    },
    async contextoEstudiante(codigo, fecha) {
      const datos = await repo.contextoEstudiante(codigo, fecha);
      if (!datos) return null;
      const { persona, matricula } = datos;
      return {
        ...seleccionar(persona, camposEstudiante),
        punto_focal:
          persona.punto_focal?.trim() || persona.habilitacion_simat?.punto_focal?.trim() || null,
        habilitacion_simat: persona.habilitacion_simat,
        fecha,
        matricula_vigente: matricula,
      };
    },
  };
}
