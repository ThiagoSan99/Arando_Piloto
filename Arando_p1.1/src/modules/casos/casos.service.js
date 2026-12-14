export class CasoCerrado extends Error {}

export function servicioCasos(repo) {
  return {
    listarCasos: repo.listarCasos,
    detallarCaso: repo.detallarCaso,
    registrarActuacionCaso(id, datos, operador) {
      return repo.enTransaccion(async (transaction) => {
        const previo = await repo.bloquearCaso(id, transaction);
        if (!previo) return null;
        if (previo.estado === 'CERRADA') throw new CasoCerrado('El caso ya está cerrado.');

        const estado = datos.tipo === 'CIERRE' ? 'CERRADA' : 'EN_SEGUIMIENTO';
        const caso = await repo.actualizarEstado(id, estado, transaction);
        const actuacion = await repo.insertarActuacion(id, datos, operador, transaction);
        if (!actuacion) throw new CasoCerrado('El caso ya tiene un cierre registrado.');
        return { caso, actuacion };
      });
    },
  };
}
