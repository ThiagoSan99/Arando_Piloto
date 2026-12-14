import assert from 'node:assert/strict';
import { test } from 'node:test';
import { servicioEstudiantes } from '../../src/modules/estudiantes/estudiantes.service.js';
test('la respuesta académica excluye la identidad personal incluso si el repositorio la entrega', async () => {
  const persona = {
    id: '1',
    codigo: 'E00001',
    estado: 'HABILITADO',
    aula_id: null,
    clei_id: null,
    habilitacion_simat: null,
    nombres: 'Nombre ficticio',
    apellidos: 'Apellido ficticio',
    cedula: 'DOC-PRUEBA',
    numero_documento: 'DOC-PRUEBA',
  };
  const servicio = servicioEstudiantes({
    riesgo: async () => ({ ...persona, nivel_riesgo: null }),
    contextoEstudiante: async () => ({ persona, matricula: null }),
  });
  const contexto = await servicio.contextoEstudiante('E00001', '2026-12-06');
  assert.deepEqual(contexto, {
    id: '1',
    codigo: 'E00001',
    estado: 'HABILITADO',
    aula_id: null,
    clei_id: null,
    punto_focal: null,
    habilitacion_simat: null,
    fecha: '2026-12-06',
    matricula_vigente: null,
  });
  const riesgo = await servicio.riesgo('E00001');
  for (const campo of ['nombres', 'apellidos', 'cedula', 'numero_documento'])
    assert.equal(Object.hasOwn(riesgo, campo), false);
});

test('expone procedencia individual y recurre a SIMAT si no existe', async () => {
  const persona = { punto_focal: null, habilitacion_simat: { punto_focal: 'SIMAT' } };
  const servicio = servicioEstudiantes({
    contextoEstudiante: async () => ({ persona, matricula: null }),
  });
  assert.equal((await servicio.contextoEstudiante('E', '2026-01-01')).punto_focal, 'SIMAT');
  persona.punto_focal = 'Individual';
  assert.equal((await servicio.contextoEstudiante('E', '2026-01-01')).punto_focal, 'Individual');
  assert.equal(persona.habilitacion_simat.punto_focal, 'SIMAT');
});
