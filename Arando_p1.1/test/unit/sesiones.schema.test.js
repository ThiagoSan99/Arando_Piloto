import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  validarCambioSesion,
  validarFiltrosSesion,
  validarNuevaSesion,
} from '../../src/modules/sesiones/sesiones.schema.js';

test('valida intervalos y entradas administrativas de sesión', () => {
  assert.deepEqual(
    validarNuevaSesion({
      grupo_docente_id: '9007199254740993',
      fecha: '2024-02-29',
      hora_inicio: '08:00',
      hora_fin: '09:30',
    }),
    {
      grupo_docente_id: '9007199254740993',
      fecha: '2024-02-29',
      hora_inicio: '08:00:00',
      hora_fin: '09:30:00',
    },
  );
  assert.throws(() =>
    validarNuevaSesion({
      grupo_docente_id: '1',
      fecha: '2026-02-29',
      hora_inicio: '08:00',
      hora_fin: '09:00',
    }),
  );
  assert.throws(() =>
    validarNuevaSesion({
      grupo_docente_id: 9007199254740992,
      fecha: '2026-01-01',
      hora_inicio: '08:00',
      hora_fin: '09:00',
    }),
  );
  assert.throws(() =>
    validarNuevaSesion({
      grupo_docente_id: ['1'],
      fecha: '2026-01-01',
      hora_inicio: '08:00',
      hora_fin: '09:00',
    }),
  );
  assert.throws(() =>
    validarNuevaSesion({
      grupo_docente_id: '1',
      fecha: '2026-01-01',
      hora_inicio: '08:00',
      hora_fin: '08:00',
    }),
  );
  assert.throws(() =>
    validarCambioSesion({
      fecha: '2026-01-01',
      hora_inicio: '08:00',
      hora_fin: '09:00',
      motivo: ' ',
    }),
  );
});

test('valida filtros de búsqueda de sesiones', () => {
  const filtros = validarFiltrosSesion(
    new URLSearchParams('estado=PROGRAMADA&desde=2026-01-01&limit=20'),
  );
  assert.equal(filtros.limit, 20);
  assert.equal(filtros.offset, 0);
  assert.throws(() => validarFiltrosSesion(new URLSearchParams('estado=DESCONOCIDO')));
  assert.throws(() =>
    validarFiltrosSesion(new URLSearchParams('hasta=2026-01-01&desde=2026-02-01')),
  );
});
