import { validarClave, validarFecha } from '../../middlewares/validacion.js';
export function consultarRiesgo({ segmento, servicios }) {
  return servicios.riesgo(validarClave(segmento, 'Código de estudiante inválido.'));
}
export function consultarContexto({ segmento, consulta, servicios }) {
  return servicios.contextoEstudiante(
    validarClave(segmento, 'Código de estudiante inválido.'),
    validarFecha(consulta),
  );
}
