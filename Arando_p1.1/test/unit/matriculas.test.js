import assert from 'node:assert/strict';
import test from 'node:test';
import { consultarHoras } from '../../src/modules/matriculas/matriculas.controller.js';
import { repositorioMatriculas } from '../../src/modules/matriculas/matriculas.repository.js';

test('la consulta preserva el identificador bigint y los decimales de las horas', async () => {
  const id = '9007199254740993';
  const resumen = {
    matricula_id: id,
    horas_cumplidas: '2.25',
    semanas: [{ horas_programadas: '3.75', horas_faltantes: '1.5', alerta_semanal: true }],
  };
  const consultas = [];
  const servicios = repositorioMatriculas({
    modelos: {
      horas: {
        findByPk: (clave, opciones) => {
          consultas.push([clave, opciones]);
          return Promise.resolve(resumen);
        },
      },
    },
  });

  const resultado = await consultarHoras({ segmento: id, servicios });
  assert.deepEqual(consultas, [[id, { raw: true }]]);
  assert.deepEqual(resultado, resumen);
});
