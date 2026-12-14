import { validarClave, validarFecha } from '../../middlewares/validacion.js';
export function consultarFormulario({ segmento, consulta, servicios }) {
  return servicios.contextoFormulario(
    validarClave(segmento, 'UID de formulario inválido.'),
    validarFecha(consulta),
  );
}
