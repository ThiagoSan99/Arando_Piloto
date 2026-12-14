import Sequelize from 'sequelize';
const { DataTypes } = Sequelize;
export function definirModelos(db) {
  const pk = { type: DataTypes.BIGINT, primaryKey: true };
  const id = DataTypes.BIGINT;
  const texto = DataTypes.TEXT;
  const dia = DataTypes.DATEONLY;
  const estado = DataTypes.BOOLEAN;
  const estudiante = db.define('estudiante', {
    id: pk,
    codigo: texto,
    estado: texto,
    aula_id: id,
    clei_id: id,
    punto_focal: texto,
  });
  const simat = db.define('habilitacion_simat', {
    id: pk,
    estudiante_id: id,
    carga_anio: DataTypes.SMALLINT,
    numero_fuente: DataTypes.INTEGER,
    etc: texto,
    zona_reportada: DataTypes.INTEGER,
    municipio_reportado: texto,
    municipio_id: texto,
    punto_focal: texto,
    ie_sede_origen: texto,
    fecha_corte: dia,
    numero_en_corte: DataTypes.INTEGER,
  });
  const matricula = db.define('matricula', {
    id: pk,
    grupo_id: id,
    estudiante_id: id,
    estado: texto,
    fecha_inicio: dia,
    fecha_fin: dia,
  });
  const grupo = db.define('grupo', { id: pk, aula_id: id, clei_id: id });
  const docencia = db.define('grupo_docente', { id: pk, grupo_id: id, docente_id: id });
  const asignacion = db.define('asignacion_docente', {
    id: pk,
    grupo_docente_id: id,
    fecha_inicio: dia,
    fecha_fin: dia,
    activa: estado,
  });
  const institucion = db.define('institucion', {
    id: pk,
    codigo_kobo: texto,
    nombre: texto,
    activa: estado,
  });
  const aula = db.define('aula', {
    id: pk,
    institucion_id: id,
    codigo_kobo: texto,
    nombre: texto,
    activa: estado,
  });
  const clei = db.define('clei', { id: pk, codigo: texto, nombre: texto, activo: estado });
  const docente = db.define('docente', { id: pk, codigo: texto, activo: estado });
  const formulario = db.define('formulario_kobo', {
    uid: { type: texto, primaryKey: true },
    grupo_docente_id: id,
    formato: texto,
    activo: estado,
  });
  const campo = db.define('campo_asistencia_kobo', {
    formulario_uid: { type: texto, primaryKey: true },
    campo: { type: texto, primaryKey: true },
    estudiante_id: id,
  });
  const indicadores = db.define('v_indicadores_estudiante', {
    estudiante_id: { type: DataTypes.BIGINT, primaryKey: true },
    codigo: DataTypes.TEXT,
    marcas: DataTypes.BIGINT,
    presentes: DataTypes.BIGINT,
    porcentaje_asistencia: DataTypes.DECIMAL,
    ausencias_historicas: DataTypes.BIGINT,
    ausencias_revalidadas: DataTypes.BIGINT,
    ausencias_efectivas: DataTypes.BIGINT,
    nivel_riesgo: DataTypes.TEXT,
  });
  const horas = db.define('v_horas_matricula', {
    matricula_id: { type: DataTypes.BIGINT, primaryKey: true },
    estudiante_id: DataTypes.BIGINT,
    grupo_id: DataTypes.BIGINT,
    horas_requeridas: DataTypes.INTEGER,
    horas_cumplidas: DataTypes.DECIMAL,
    horas_pendientes: DataTypes.DECIMAL,
    porcentaje_cumplimiento: DataTypes.DECIMAL,
    horas_maximas_semanales: DataTypes.INTEGER,
    horas_registradas: DataTypes.DECIMAL,
    horas_excedentes: DataTypes.DECIMAL,
    cumple_horas: DataTypes.BOOLEAN,
    matricula_finalizada: DataTypes.BOOLEAN,
    meta_pendiente_al_cierre: DataTypes.BOOLEAN,
    fecha_corte: dia,
    semanas: DataTypes.JSON,
  });
  estudiante.hasOne(simat, { as: 'habilitacion_simat', foreignKey: 'estudiante_id' });
  estudiante.hasMany(matricula, { as: 'matriculas', foreignKey: 'estudiante_id' });
  matricula.belongsTo(grupo, { as: 'grupo', foreignKey: 'grupo_id' });
  grupo.belongsTo(aula, { as: 'aula', foreignKey: 'aula_id' });
  grupo.belongsTo(clei, { as: 'clei', foreignKey: 'clei_id' });
  aula.belongsTo(institucion, { as: 'institucion', foreignKey: 'institucion_id' });
  formulario.belongsTo(docencia, { as: 'docencia', foreignKey: 'grupo_docente_id' });
  docencia.belongsTo(grupo, { as: 'grupo', foreignKey: 'grupo_id' });
  docencia.belongsTo(docente, { as: 'docente', foreignKey: 'docente_id' });
  campo.belongsTo(estudiante, { as: 'estudiante', foreignKey: 'estudiante_id' });
  return { estudiante, matricula, formulario, asignacion, campo, indicadores, horas };
}
