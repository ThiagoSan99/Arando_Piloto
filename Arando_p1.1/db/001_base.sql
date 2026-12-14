-- Migración inicial, ejecutar una vez en la base de destino. PostgreSQL 9.5.
BEGIN;
CREATE SCHEMA arando;
SET LOCAL search_path = arando, pg_catalog;

CREATE TABLE proyecto (
    id bigserial PRIMARY KEY,
    nombre text NOT NULL,
    descripcion text,
    fecha_inicio date,
    fecha_fin date,
    activo boolean NOT NULL DEFAULT true,
    fecha_creacion timestamptz NOT NULL DEFAULT now(),
    fecha_actualizacion timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE departamento (
    id bigserial PRIMARY KEY,
    nombre text NOT NULL UNIQUE,
    codigo_dane varchar(2) UNIQUE CHECK (codigo_dane ~ '^[0-9]{2}$')
);

CREATE TABLE municipio (
    codigo_dane varchar(5) PRIMARY KEY CHECK (codigo_dane ~ '^[0-9]{5}$'),
    departamento_id bigint NOT NULL REFERENCES departamento,
    nombre text NOT NULL,
    UNIQUE (departamento_id, nombre)
);

CREATE TABLE zona (
    id bigserial PRIMARY KEY,
    proyecto_id bigint NOT NULL REFERENCES proyecto,
    departamento_id bigint NOT NULL REFERENCES departamento,
    nombre text NOT NULL,
    descripcion text,
    activa boolean NOT NULL DEFAULT true,
    UNIQUE (proyecto_id, departamento_id, nombre)
);

CREATE TABLE institucion (
    id bigserial PRIMARY KEY,
    zona_id bigint NOT NULL REFERENCES zona,
    nombre text NOT NULL,
    codigo_dane text,
    codigo_kobo text UNIQUE,
    municipio_reportado text,
    municipio_id varchar(5) REFERENCES municipio,
    direccion text,
    latitud numeric(9,6),
    longitud numeric(9,6),
    activa boolean NOT NULL DEFAULT true,
    fecha_creacion timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE aula (
    id bigserial PRIMARY KEY,
    institucion_id bigint NOT NULL REFERENCES institucion,
    nombre text NOT NULL,
    descripcion text,
    codigo_kobo text UNIQUE,
    activa boolean NOT NULL DEFAULT true,
    UNIQUE (institucion_id, nombre),
    UNIQUE (id, institucion_id)
);

CREATE TABLE clei (
    id bigserial PRIMARY KEY,
    codigo text NOT NULL UNIQUE,
    nombre text NOT NULL,
    descripcion text,
    activo boolean NOT NULL DEFAULT true,
    horas_presenciales_requeridas integer NOT NULL DEFAULT 0 CHECK (horas_presenciales_requeridas >= 0),
    horas_autonomas_requeridas integer NOT NULL DEFAULT 0 CHECK (horas_autonomas_requeridas >= 0)
);

CREATE TABLE docente (
    id bigserial PRIMARY KEY,
    codigo text NOT NULL UNIQUE,
    institucion_id bigint NOT NULL REFERENCES institucion,
    nombres text NOT NULL,
    apellidos text NOT NULL,
    correo text,
    telefono text,
    activo boolean NOT NULL DEFAULT true,
    fecha_creacion timestamptz NOT NULL DEFAULT now(),
    UNIQUE (id, institucion_id)
);

CREATE TABLE estudiante (
    id bigserial PRIMARY KEY,
    codigo text NOT NULL UNIQUE,
    aula_id bigint REFERENCES aula,
    clei_id bigint REFERENCES clei,
    estado text NOT NULL DEFAULT 'HABILITADO' CHECK (estado IN ('HABILITADO','ACTIVO','APROBADO','RETIRADO')),
    fecha_ingreso date,
    fecha_finalizacion date,
    fecha_creacion timestamptz NOT NULL DEFAULT now(),
    CHECK (estado = 'HABILITADO' OR (aula_id IS NOT NULL AND clei_id IS NOT NULL))
);

CREATE TABLE carga_simat (
    anio smallint PRIMARY KEY CHECK (anio > 0),
    huella_archivo varchar(64) NOT NULL CHECK (huella_archivo ~ '^[0-9a-fA-F]{64}$')
);

CREATE TABLE habilitacion_simat (
    id bigserial PRIMARY KEY,
    carga_anio smallint NOT NULL REFERENCES carga_simat,
    estudiante_id bigint NOT NULL UNIQUE REFERENCES estudiante,
    numero_fuente integer NOT NULL CHECK (numero_fuente >= 0),
    zona_reportada integer NOT NULL CHECK (zona_reportada >= 0),
    etc text NOT NULL,
    municipio_reportado text,
    municipio_id varchar(5) REFERENCES municipio,
    punto_focal text,
    ie_sede_origen text,
    fecha_corte date,
    numero_en_corte integer CHECK (numero_en_corte >= 0),
    UNIQUE (carga_anio, numero_fuente),
    UNIQUE (carga_anio, fecha_corte, numero_en_corte)
);

-- El grupo identifica aula y ciclo a través de los cambios de docente.
CREATE TABLE grupo (
    id bigserial PRIMARY KEY,
    aula_id bigint NOT NULL REFERENCES aula,
    clei_id bigint NOT NULL REFERENCES clei,
    UNIQUE (aula_id, clei_id),
    UNIQUE (id, aula_id)
);

CREATE TABLE matricula (
    id bigserial PRIMARY KEY,
    grupo_id bigint NOT NULL REFERENCES grupo,
    estudiante_id bigint NOT NULL REFERENCES estudiante,
    fecha_inicio date NOT NULL,
    fecha_fin date,
    estado text NOT NULL DEFAULT 'EN_CURSO' CHECK (estado IN ('EN_CURSO','APROBADA','RETIRADA')),
    observaciones text,
    fecha_creacion timestamptz NOT NULL DEFAULT now(),
    CHECK (fecha_fin >= fecha_inicio),
    UNIQUE (id, estudiante_id, grupo_id)
);

CREATE UNIQUE INDEX matricula_en_curso ON matricula (estudiante_id) WHERE estado = 'EN_CURSO';
CREATE INDEX matricula_por_grupo ON matricula (grupo_id, fecha_inicio);

-- Contexto común a sesiones, horarios, formularios y asignaciones.
-- Las dos FK de institución impiden asociar un docente a un aula de otra sede.
CREATE TABLE grupo_docente (
    id bigserial PRIMARY KEY,
    grupo_id bigint NOT NULL,
    docente_id bigint NOT NULL,
    aula_id bigint NOT NULL,
    institucion_id bigint NOT NULL,
    FOREIGN KEY (grupo_id, aula_id) REFERENCES grupo (id, aula_id),
    FOREIGN KEY (aula_id, institucion_id) REFERENCES aula (id, institucion_id),
    FOREIGN KEY (docente_id, institucion_id) REFERENCES docente (id, institucion_id),
    UNIQUE (grupo_id, docente_id),
    UNIQUE (id, grupo_id)
);

CREATE TABLE asignacion_docente (
    id bigserial PRIMARY KEY,
    grupo_docente_id bigint NOT NULL REFERENCES grupo_docente,
    fecha_inicio date NOT NULL,
    fecha_fin date,
    activa boolean NOT NULL DEFAULT true,
    fecha_creacion timestamptz NOT NULL DEFAULT now(),
    CHECK (fecha_fin >= fecha_inicio),
    UNIQUE (id, grupo_docente_id)
);

CREATE UNIQUE INDEX asignacion_activa ON asignacion_docente (grupo_docente_id) WHERE activa;

CREATE TABLE horario (
    id bigserial PRIMARY KEY,
    grupo_docente_id bigint NOT NULL REFERENCES grupo_docente,
    dia_semana smallint NOT NULL CHECK (dia_semana BETWEEN 0 AND 6),
    hora_inicio time NOT NULL,
    hora_fin time NOT NULL CHECK (hora_fin > hora_inicio),
    activo boolean NOT NULL DEFAULT true,
    fecha_creacion timestamptz NOT NULL DEFAULT now(),
    UNIQUE (id, grupo_docente_id)
);

CREATE TABLE sesion (
    id bigserial PRIMARY KEY,
    grupo_docente_id bigint NOT NULL,
    grupo_id bigint NOT NULL,
    asignacion_id bigint,
    horario_id bigint,
    fecha date NOT NULL,
    hora_inicio time NOT NULL,
    hora_fin time NOT NULL CHECK (hora_fin > hora_inicio),
    estado text NOT NULL CHECK (estado IN ('PROGRAMADA','REALIZADA','CANCELADA','REPROGRAMADA')),
    observaciones text,
    fecha_creacion timestamptz NOT NULL DEFAULT now(),
    fecha_actualizacion timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (grupo_docente_id, grupo_id) REFERENCES grupo_docente (id, grupo_id),
    FOREIGN KEY (asignacion_id, grupo_docente_id) REFERENCES asignacion_docente (id, grupo_docente_id),
    FOREIGN KEY (horario_id, grupo_docente_id) REFERENCES horario (id, grupo_docente_id),
    UNIQUE (grupo_docente_id, fecha, hora_inicio),
    UNIQUE (id, grupo_id)
);

CREATE TABLE asistencia (
    id bigserial PRIMARY KEY,
    estudiante_id bigint NOT NULL REFERENCES estudiante,
    sesion_id bigint NOT NULL,
    grupo_id bigint NOT NULL,
    matricula_id bigint,
    estado text NOT NULL CHECK (estado IN ('PRESENTE','AUSENTE')),
    fecha_registro timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (sesion_id, grupo_id) REFERENCES sesion (id, grupo_id),
    FOREIGN KEY (matricula_id, estudiante_id, grupo_id) REFERENCES matricula (id, estudiante_id, grupo_id),
    UNIQUE (estudiante_id, sesion_id),
    UNIQUE (id, estado)
);

CREATE INDEX asistencia_por_sesion ON asistencia (sesion_id);
CREATE INDEX asistencia_por_matricula ON asistencia (matricula_id);

-- La validación se aplica al registrar la marca. Un cambio administrativo
-- posterior de la sesión se refleja en las vistas, sin borrar el histórico.
CREATE FUNCTION comprobar_sesion_asistencia() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    PERFORM 1 FROM arando.sesion WHERE id = NEW.sesion_id AND estado = 'REALIZADA' FOR SHARE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'La asistencia requiere una sesión realizada' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER asistencia_en_clase_realizada
    BEFORE INSERT OR UPDATE OF sesion_id, estado ON asistencia
    FOR EACH ROW EXECUTE PROCEDURE comprobar_sesion_asistencia();

CREATE TABLE revalidacion (
    id bigserial PRIMARY KEY,
    asistencia_id bigint NOT NULL,
    estado_original text NOT NULL DEFAULT 'AUSENTE' CHECK (estado_original = 'AUSENTE'),
    decision text NOT NULL CHECK (decision IN ('APROBADA','RECHAZADA')),
    tipo_autorizador text NOT NULL CHECK (tipo_autorizador IN ('DOCENTE','COORDINADOR')),
    autorizado_por text NOT NULL,
    registrado_por text NOT NULL,
    motivo text NOT NULL,
    fecha_decision date NOT NULL,
    fecha_registro timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (asistencia_id, estado_original) REFERENCES asistencia (id, estado)
);
CREATE INDEX revalidacion_por_asistencia ON revalidacion (asistencia_id, decision);

CREATE TABLE formulario_kobo (
    uid text PRIMARY KEY,
    grupo_docente_id bigint NOT NULL REFERENCES grupo_docente,
    formato text NOT NULL CHECK (formato IN ('INDIVIDUAL','GRUPAL_V1')),
    activo boolean NOT NULL DEFAULT false,
    fecha_creacion timestamptz NOT NULL DEFAULT now(),
    fecha_actualizacion timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE campo_asistencia_kobo (
    formulario_uid text NOT NULL REFERENCES formulario_kobo,
    campo text NOT NULL,
    estudiante_id bigint NOT NULL REFERENCES estudiante,
    PRIMARY KEY (formulario_uid, campo),
    UNIQUE (formulario_uid, estudiante_id)
);

-- El UID de procedencia también existe en envíos antiguos sin configuración.
CREATE TABLE importacion_kobo (
    id bigserial PRIMARY KEY,
    formulario_uid text NOT NULL,
    envio_id bigint NOT NULL,
    envio_uuid text,
    formato text NOT NULL CHECK (formato IN ('INDIVIDUAL','GRUPAL_V1')),
    estado text NOT NULL CHECK (estado IN ('CREADA','EXISTENTE','ERROR')),
    detalle_error text,
    fecha_procesamiento timestamptz NOT NULL DEFAULT now(),
    UNIQUE (formulario_uid, envio_id)
);

CREATE TABLE detalle_kobo (
    importacion_id bigint NOT NULL REFERENCES importacion_kobo,
    asistencia_id bigint NOT NULL REFERENCES asistencia,
    campo_formulario text,
    PRIMARY KEY (importacion_id, asistencia_id)
);
CREATE INDEX detalle_por_asistencia ON detalle_kobo (asistencia_id);
CREATE UNIQUE INDEX detalle_por_pregunta ON detalle_kobo (importacion_id, campo_formulario)
    WHERE campo_formulario IS NOT NULL AND campo_formulario <> '';

CREATE DOMAIN nivel_alerta AS text CHECK (VALUE IN ('TEMPRANA','AMARILLA','ROJA'));
CREATE DOMAIN estado_alerta AS text CHECK (VALUE IN ('ABIERTA','EN_SEGUIMIENTO','CERRADA'));

CREATE TABLE alerta (
    id bigserial PRIMARY KEY,
    estudiante_id bigint NOT NULL REFERENCES estudiante,
    nivel nivel_alerta NOT NULL,
    cantidad_ausencias integer NOT NULL CHECK (cantidad_ausencias >= 0),
    estado estado_alerta NOT NULL DEFAULT 'ABIERTA',
    descripcion text,
    fecha_generacion timestamptz NOT NULL DEFAULT now(),
    fecha_cierre timestamptz
);

CREATE TABLE seguimiento (
    id bigserial PRIMARY KEY,
    alerta_id bigint NOT NULL REFERENCES alerta,
    responsable text NOT NULL,
    accion_realizada text NOT NULL,
    observaciones text,
    fecha_seguimiento timestamptz NOT NULL,
    fecha_registro timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE caso_alerta (
    id bigserial PRIMARY KEY,
    estudiante_id bigint NOT NULL REFERENCES estudiante,
    nivel_actual nivel_alerta,
    ausencias_efectivas integer NOT NULL CHECK (ausencias_efectivas >= 0),
    estado estado_alerta NOT NULL DEFAULT 'ABIERTA',
    fecha_apertura timestamptz NOT NULL DEFAULT now(),
    fecha_actualizacion timestamptz NOT NULL DEFAULT now(),
    fecha_cierre timestamptz,
    observaciones text
);
CREATE UNIQUE INDEX caso_activo ON caso_alerta (estudiante_id) WHERE estado IN ('ABIERTA','EN_SEGUIMIENTO');

CREATE TABLE notificacion_ausencia (
    id bigserial PRIMARY KEY,
    asistencia_referencia bigint NOT NULL,
    asistencia_id bigint REFERENCES asistencia ON DELETE SET NULL,
    caso_id bigint REFERENCES caso_alerta ON DELETE SET NULL,
    identificador uuid NOT NULL UNIQUE,
    destinatario text NOT NULL,
    asunto text NOT NULL,
    cuerpo text NOT NULL,
    estado text NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN
        ('PENDIENTE','ENVIANDO','ENVIADA','FALLIDA','INCIERTA','OMITIDA','BLOQUEADA')),
    origen text NOT NULL DEFAULT 'AUTOMATICA',
    ultimo_error text,
    fecha_creacion timestamptz NOT NULL DEFAULT now(),
    fecha_actualizacion timestamptz NOT NULL DEFAULT now(),
    fecha_envio timestamptz,
    UNIQUE (asistencia_referencia, destinatario)
);

CREATE TABLE intento_notificacion (
    id bigserial PRIMARY KEY,
    notificacion_id bigint NOT NULL REFERENCES notificacion_ausencia,
    numero integer NOT NULL CHECK (numero > 0),
    estado text NOT NULL,
    fase text NOT NULL,
    tipo_error text,
    codigo_smtp smallint,
    fecha_inicio timestamptz NOT NULL DEFAULT now(),
    fecha_fin timestamptz,
    UNIQUE (notificacion_id, numero)
);

CREATE VIEW v_asistencia_realizada AS
SELECT a.id, a.sesion_id, a.estudiante_id, a.matricula_id, a.estado,
       EXISTS (SELECT 1 FROM revalidacion r
               WHERE r.asistencia_id = a.id AND r.decision = 'APROBADA') AS revalidada
FROM asistencia a
JOIN sesion s ON s.id = a.sesion_id
WHERE s.estado = 'REALIZADA';

-- Reproduce round((parte / total) * 100, 2) de Python, incluidos los empates.
CREATE FUNCTION porcentaje(parte bigint, total bigint) RETURNS numeric
LANGUAGE plpgsql IMMUTABLE STRICT AS $$
DECLARE
    valor double precision;
    centesimas double precision;
    inferior numeric;
    diferencia double precision;
BEGIN
    IF total = 0 THEN RETURN 0; END IF;
    valor := (parte::double precision / total) * 100;
    centesimas := valor * 100;
    inferior := floor(centesimas)::bigint;
    IF centesimas - floor(centesimas) = 0.5 THEN
        -- En un aparente empate, comparar el punto medio con 100 * valor
        -- en tres términos binarios exactos (64 + 32 + 4).
        diferencia := ((centesimas - 64 * valor) - 32 * valor) - 4 * valor;
        IF diferencia < 0 OR (diferencia = 0 AND mod(inferior, 2) = 1) THEN
            inferior := inferior + 1;
        END IF;
    ELSIF centesimas - floor(centesimas) > 0.5 THEN
        inferior := inferior + 1;
    END IF;
    RETURN inferior * 0.01;
END $$;

CREATE VIEW v_indicadores_estudiante AS
WITH totales AS (
    SELECT e.id AS estudiante_id, e.codigo, count(a.id) AS marcas,
           count(*) FILTER (WHERE a.estado = 'PRESENTE') AS presentes,
           count(*) FILTER (WHERE a.estado = 'AUSENTE') AS historicas,
           count(*) FILTER (WHERE a.estado = 'AUSENTE' AND NOT a.revalidada) AS efectivas
    FROM estudiante e LEFT JOIN v_asistencia_realizada a ON a.estudiante_id = e.id
    GROUP BY e.id, e.codigo
)
SELECT estudiante_id, codigo, marcas, presentes,
       porcentaje(presentes, marcas) AS porcentaje_asistencia,
       historicas AS ausencias_historicas, historicas - efectivas AS ausencias_revalidadas,
       efectivas AS ausencias_efectivas,
       CASE WHEN efectivas >= 3 THEN 'ROJA' WHEN efectivas = 2 THEN 'AMARILLA'
            WHEN efectivas = 1 THEN 'TEMPRANA' END AS nivel_riesgo
FROM totales;

CREATE VIEW v_horas_matricula AS
WITH horas AS (
    SELECT m.id AS matricula_id, m.estudiante_id, m.grupo_id, c.horas_presenciales_requeridas AS meta,
           5 * count(a.id) AS cumplidas
    FROM matricula m JOIN grupo g ON g.id = m.grupo_id JOIN clei c ON c.id = g.clei_id
    LEFT JOIN v_asistencia_realizada a ON a.matricula_id = m.id AND (a.estado = 'PRESENTE' OR a.revalidada)
    GROUP BY m.id, c.horas_presenciales_requeridas
)
SELECT matricula_id, estudiante_id, grupo_id, meta AS horas_requeridas, cumplidas AS horas_cumplidas,
       greatest(meta - cumplidas, 0) AS horas_pendientes,
       porcentaje(cumplidas, meta) AS porcentaje_cumplimiento
FROM horas;

COMMIT;
