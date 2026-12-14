import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { verificarBearer } from '../middlewares/autenticacion.js';
import { resolverError } from '../middlewares/errores.js';
import { rutasSalud } from '../modules/salud/salud.routes.js';
import { rutasEstudiantes } from '../modules/estudiantes/estudiantes.routes.js';
import { rutasFormularios } from '../modules/formularios/formularios.routes.js';
import { rutasMatriculas } from '../modules/matriculas/matriculas.routes.js';
import { rutasReportes } from '../modules/asistencia/reportes.routes.js';
import { rutasEnvios } from '../modules/asistencia/envios.routes.js';
import { rutasRevalidaciones } from '../modules/asistencia/revalidaciones.routes.js';
import { rutasCasos } from '../modules/casos/casos.routes.js';
import { configurarRevalidacion } from '../config/entorno.js';
import { rutasSesiones } from '../modules/sesiones/sesiones.routes.js';
const rutas = [
  ...rutasSalud,
  ...rutasEstudiantes,
  ...rutasFormularios,
  ...rutasMatriculas,
  ...rutasReportes,
  ...rutasEnvios,
  ...rutasRevalidaciones,
  ...rutasCasos,
  ...rutasSesiones,
];
function responder(res, estado, datos, cabeceras = {}) {
  res.writeHead(estado, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...cabeceras,
  });
  res.end(JSON.stringify(datos));
}
export function crearApi(servicios, token, gestorToken, revalidacion, adminToken) {
  const autorizado = verificarBearer(token);
  const esGestor = gestorToken ? verificarBearer(gestorToken) : () => false;
  const credencial = configurarRevalidacion(revalidacion, token, gestorToken);
  const esOperador = credencial ? verificarBearer(credencial.token) : () => false;
  const esAdmin = adminToken ? verificarBearer(adminToken) : () => false;
  return createServer({ headersTimeout: 15000, requestTimeout: 30000 }, async (req, res) => {
    const requestId = randomUUID();
    res.setHeader('X-Request-Id', requestId);
    const pos = req.url.indexOf('?');
    const ruta = pos < 0 ? req.url : req.url.slice(0, pos);
    const recurso =
      rutas.find((r) => r.patron.test(ruta) && (r.metodo ?? 'GET') === req.method) ||
      rutas.find((r) => r.patron.test(ruta));
    if (!recurso) return responder(res, 404, { error: 'Ruta inexistente.' });
    const metodo = recurso.metodo ?? 'GET';
    const cabecera = req.headers.authorization;
    if (req.method !== metodo)
      return responder(res, 405, { error: 'Método no permitido.' }, { Allow: metodo });
    if (recurso.operador && (autorizado(cabecera) || esGestor(cabecera)))
      return responder(res, 403, { error: `Se requiere el permiso de ${recurso.operador}.` });
    if (recurso.gestor && autorizado(cabecera))
      return responder(res, 403, { error: 'Se requiere el permiso de la persona gestora.' });
    if (recurso.admin && (autorizado(cabecera) || esGestor(cabecera) || esOperador(cabecera)))
      return responder(res, 403, { error: 'Se requiere el permiso de administración.' });
    const verificar = recurso.admin
      ? esAdmin
      : recurso.operador
        ? esOperador
        : recurso.gestor
          ? esGestor
          : autorizado;
    if (!recurso.publica && !verificar(cabecera))
      return responder(
        res,
        401,
        { error: 'Se requiere un token válido.' },
        { 'WWW-Authenticate': 'Bearer' },
      );
    try {
      const resultado = await recurso.atender({
        segmento: recurso.patron.exec(ruta)[1],
        consulta: new URLSearchParams(pos < 0 ? '' : req.url.slice(pos + 1)),
        servicios,
        req,
        operador: recurso.operador ? credencial?.operador : undefined,
      });
      if (resultado == null) return responder(res, 404, { error: recurso.ausente });
      responder(res, recurso.estado ?? 200, resultado);
    } catch (error) {
      const { estado, mensaje } = resolverError(error, requestId);
      responder(res, estado, { error: mensaje });
    }
  });
}
