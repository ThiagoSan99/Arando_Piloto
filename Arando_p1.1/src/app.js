import { abrirBase } from './db/conexion.js';
import { listarEnvios } from './modules/asistencia/envios.repository.js';
import { sincronizar } from './integrations/sincronizacion.js';
import { reporteSesion } from './modules/asistencia/reporte.repository.js';
import {
  listarAusenciasPendientes,
  registrarRevalidacion,
} from './modules/asistencia/revalidaciones.repository.js';
import { crearApi } from './http/api.js';
import { verificarVistas } from './modules/salud/salud.repository.js';
import { repositorioEstudiantes } from './modules/estudiantes/estudiantes.repository.js';
import { servicioEstudiantes } from './modules/estudiantes/estudiantes.service.js';
import { repositorioFormularios } from './modules/formularios/formularios.repository.js';
import { servicioFormularios } from './modules/formularios/formularios.service.js';
import { repositorioMatriculas } from './modules/matriculas/matriculas.repository.js';
import { repositorioCasos } from './modules/casos/casos.repository.js';
import { servicioCasos } from './modules/casos/casos.service.js';
import { repositorioSesiones } from './modules/sesiones/sesiones.repository.js';
export function crearAplicacion(config) {
  const base = abrirBase(config.postgres);
  const servicios = {
    listarEnvios: (antes) =>
      listarEnvios(base.db, config.kobo?.uid ?? config.uidConsulta ?? null, antes),
    reporteSesion: (id) => reporteSesion(base.db, id),
    listarAusenciasPendientes: (antes) => listarAusenciasPendientes(base.db, antes),
    registrarRevalidacion: (id, decision, operador) =>
      registrarRevalidacion(base.db, id, decision, operador),
    verificar: () => verificarVistas(base.db),
    ...servicioCasos(repositorioCasos(base.db)),
    ...servicioEstudiantes(repositorioEstudiantes(base)),
    ...servicioFormularios(repositorioFormularios(base)),
    ...repositorioMatriculas(base),
    ...repositorioSesiones(base.db),
  };
  return {
    servidor: crearApi(
      servicios,
      config.token,
      config.gestorToken,
      config.revalidacion,
      config.adminToken,
    ),
    cerrarBase: () => base.db.close(),
    sincronizarKobo: (signal) => sincronizar(base.db, config.kobo, config.destinatarios, signal),
  };
}
