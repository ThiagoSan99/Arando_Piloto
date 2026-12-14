export function repositorioMatriculas({ modelos }) {
  return { horas: (id) => modelos.horas.findByPk(id, { raw: true }) };
}
