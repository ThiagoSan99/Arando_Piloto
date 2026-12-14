export function servicioFormularios(repo) {
  return {
    async contextoFormulario(uid, fecha) {
      const datos = await repo.contextoFormulario(uid, fecha);
      if (!datos) return null;
      const { config, asignacion, filas } = datos;
      const grupo = config.docencia.grupo;
      const campos = filas.map(({ campo, estudiante }) => ({
        campo,
        codigo_estudiante: estudiante.codigo,
        punto_focal:
          estudiante.punto_focal?.trim() ||
          estudiante.habilitacion_simat?.punto_focal?.trim() ||
          null,
        pertenece_al_grupo:
          estudiante.aula_id === grupo.aula_id && estudiante.clei_id === grupo.clei_id,
        matricula_vigente_id: estudiante.matriculas[0]?.id ?? null,
      }));
      return { ...config, fecha, asignacion_vigente: asignacion, campos };
    },
  };
}
