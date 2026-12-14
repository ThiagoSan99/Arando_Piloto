import { validarMatricula } from '../../middlewares/validacion.js';
export function consultarHoras({ segmento, servicios }) {
  return servicios.horas(validarMatricula(segmento));
}
