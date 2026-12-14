# Diccionario de datos del piloto Arando

**Corte del 5 de diciembre de 2026.** Base local `arando_db`, esquema `public`, PostgreSQL 18.6. El catálogo contiene 248 columnas en 36 tablas. La migración de seguimiento más reciente aplicada es `0033_vincular_municipios_corte`.

El nombre de cada columna, su tipo, nulabilidad, claves y restricciones proceden de PostgreSQL. Los valores iniciales y dominios de la aplicación proceden de Django. «Sí» en **NULL** permite el valor SQL nulo. Los campos de texto también pueden contener una cadena vacía. «—» en **Inicial** indica que no se declara un valor explícito. «Identidad SQL» permite que PostgreSQL asigne la clave. Las demás indicaciones de esa columna corresponden a Django, salvo la mención expresa de SQL.

PK identifica una fila, FK referencia otra tabla y U indica unicidad de una sola columna. Las restricciones compuestas, condicionales y de comprobación figuran bajo cada tabla. Las políticas de borrado indicadas entre paréntesis son las de Django. En la base, las FK son diferibles e inicialmente diferidas, con la acción predeterminada de PostgreSQL, `NO ACTION`.

[Modelo, diagramas y reglas académicas](modelo_referencia_piloto_2026-12-05.md) · [Definición física completa e índices](esquema_piloto_2026-12-05.sql)

## Índice

**Organización y territorio**  
[`seguimiento_proyecto`](#seguimiento_proyecto) · [`seguimiento_departamento`](#seguimiento_departamento) · [`seguimiento_municipio`](#seguimiento_municipio) · [`seguimiento_zona`](#seguimiento_zona) · [`seguimiento_institucion`](#seguimiento_institucion) · [`seguimiento_aula`](#seguimiento_aula)

**Población y trayectoria académica**  
[`seguimiento_clei`](#seguimiento_clei) · [`seguimiento_docente`](#seguimiento_docente) · [`seguimiento_estudiante`](#seguimiento_estudiante) · [`seguimiento_cargainicialsimat`](#seguimiento_cargainicialsimat) · [`seguimiento_habilitacionsimat`](#seguimiento_habilitacionsimat) · [`seguimiento_matriculaclei`](#seguimiento_matriculaclei) · [`seguimiento_asignaciondocenteclei`](#seguimiento_asignaciondocenteclei)

**Clases y asistencia**  
[`seguimiento_horario`](#seguimiento_horario) · [`seguimiento_sesionclase`](#seguimiento_sesionclase) · [`seguimiento_asistencia`](#seguimiento_asistencia) · [`seguimiento_revalidacionasistencia`](#seguimiento_revalidacionasistencia)

**Recepción de KoboToolbox**  
[`seguimiento_formulariokobo`](#seguimiento_formulariokobo) · [`seguimiento_campoasistenciakobo`](#seguimiento_campoasistenciakobo) · [`seguimiento_registroimportacionkobo`](#seguimiento_registroimportacionkobo) · [`seguimiento_detalleimportacionkobo`](#seguimiento_detalleimportacionkobo)

**Alertas, seguimiento y correo**  
[`seguimiento_alerta`](#seguimiento_alerta) · [`seguimiento_seguimiento`](#seguimiento_seguimiento) · [`seguimiento_casoalerta`](#seguimiento_casoalerta) · [`seguimiento_notificacionausencia`](#seguimiento_notificacionausencia) · [`seguimiento_intentonotificacionausencia`](#seguimiento_intentonotificacionausencia)

**Administración de Django**  
[`auth_user`](#auth_user) · [`auth_group`](#auth_group) · [`django_content_type`](#django_content_type) · [`auth_permission`](#auth_permission) · [`auth_group_permissions`](#auth_group_permissions) · [`auth_user_groups`](#auth_user_groups) · [`auth_user_user_permissions`](#auth_user_user_permissions) · [`django_admin_log`](#django_admin_log) · [`django_session`](#django_session) · [`django_migrations`](#django_migrations)

## Organización y territorio

### seguimiento_proyecto

Un proyecto educativo que agrupa zonas de operación.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `bigint` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `nombre` | `character varying(200)` | No | — | Nombre con el que se identifica la entidad. |
| `descripcion` | `text` | No | — | Descripción de la entidad o del evento. |
| `fecha_inicio` | `date` | Sí | — | Fecha en que comienza la vigencia. |
| `fecha_fin` | `date` | Sí | — | Última fecha de la vigencia. |
| `activo` | `boolean` | No | `true` | Indica si está activo. |
| `fecha_creacion` | `timestamp with time zone` | No | Al crear | Momento de creación del registro. |
| `fecha_actualizacion` | `timestamp with time zone` | No | Al guardar | Momento de la última actualización registrada. |

### seguimiento_departamento

Un departamento del catálogo territorial. El nombre y el código DANE tienen unicidad independiente.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `bigint` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `nombre` | `character varying(100)` | No | — | U. Nombre con el que se identifica la entidad. |
| `codigo_dane` | `character varying(2)` | Sí | — | U. Código DANE departamental de dos posiciones. |

### seguimiento_municipio

Un municipio DIVIPOLA perteneciente a un departamento. Su PK es un código de texto de cinco dígitos.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `codigo_dane` | `character varying(5)` | No | — | PK. Código DIVIPOLA de cinco dígitos. Conservar como texto para respetar ceros iniciales. |
| `nombre` | `character varying(150)` | No | — | Nombre con el que se identifica la entidad. |
| `departamento_id` | `bigint` | No | — | FK → `seguimiento_departamento.id` (PROTECT) |

**Reglas adicionales de PostgreSQL**

- `UNIQUE (departamento_id, nombre)`.

### seguimiento_zona

Una zona operativa de un proyecto dentro de un departamento.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `bigint` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `nombre` | `character varying(150)` | No | — | Nombre con el que se identifica la entidad. |
| `descripcion` | `text` | No | — | Descripción de la entidad o del evento. |
| `activa` | `boolean` | No | `true` | Indica si está activa. |
| `departamento_id` | `bigint` | No | — | FK → `seguimiento_departamento.id` (PROTECT) |
| `proyecto_id` | `bigint` | No | — | FK → `seguimiento_proyecto.id` (PROTECT) |

**Reglas adicionales de PostgreSQL**

- `UNIQUE (proyecto_id, departamento_id, nombre)`.

### seguimiento_institucion

Una institución educativa vinculada a una zona. Conserva localización, municipio reportado y vínculo opcional al catálogo.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `bigint` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `nombre` | `character varying(200)` | No | — | Nombre con el que se identifica la entidad. |
| `codigo_dane` | `character varying(30)` | No | — | Código DANE reportado para la institución. |
| `direccion` | `character varying(250)` | No | — | Dirección física reportada. |
| `municipio` | `character varying(150)` | No | — | Nombre del municipio tal como se recibió de la fuente. |
| `activa` | `boolean` | No | `true` | Indica si está activa. |
| `fecha_creacion` | `timestamp with time zone` | No | Al crear | Momento de creación del registro. |
| `zona_id` | `bigint` | No | — | FK → `seguimiento_zona.id` (PROTECT) |
| `latitud` | `numeric(9,6)` | Sí | — | Coordenada geográfica de latitud en grados decimales. |
| `longitud` | `numeric(9,6)` | Sí | — | Coordenada geográfica de longitud en grados decimales. |
| `codigo_kobo` | `character varying(40)` | Sí | — | U. Código de integración usado para reconocer esta entidad en Kobo. |
| `municipio_id` | `character varying(5)` | Sí | — | FK → `seguimiento_municipio.codigo_dane` (PROTECT). Municipio normalizado de la institución. |

### seguimiento_aula

Un aula o grupo operativo de una institución. Su nombre es único dentro de esa institución.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `bigint` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `nombre` | `character varying(100)` | No | — | Nombre con el que se identifica la entidad. |
| `descripcion` | `text` | No | — | Descripción de la entidad o del evento. |
| `activa` | `boolean` | No | `true` | Indica si está activa. |
| `institucion_id` | `bigint` | No | — | FK → `seguimiento_institucion.id` (PROTECT) |
| `codigo_kobo` | `character varying(40)` | Sí | — | U. Código de integración usado para reconocer esta entidad en Kobo. |

**Reglas adicionales de PostgreSQL**

- `UNIQUE (institucion_id, nombre)`.

## Población y trayectoria académica

### seguimiento_clei

Un Ciclo Lectivo Especial Integrado (CLEI), con sus metas de horas presenciales y autónomas.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `bigint` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `codigo` | `character varying(10)` | No | — | U. Código de negocio de la entidad en el piloto. |
| `nombre` | `character varying(100)` | No | — | Nombre con el que se identifica la entidad. |
| `descripcion` | `text` | No | — | Descripción de la entidad o del evento. |
| `activo` | `boolean` | No | `true` | Indica si está activo. |
| `horas_autonomas_requeridas` | `integer` | No | `0` | Meta de trabajo autónomo expresada en horas. |
| `horas_presenciales_requeridas` | `integer` | No | `0` | Meta de horas presenciales para completar el CLEI. |

**Reglas adicionales de PostgreSQL**

- `CHECK ((horas_autonomas_requeridas >= 0))`.
- `CHECK ((horas_presenciales_requeridas >= 0))`.

### seguimiento_docente

Un docente identificado por código del piloto y adscrito a una institución.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `bigint` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `codigo` | `character varying(30)` | No | — | U. Código de negocio de la entidad en el piloto. |
| `nombres` | `character varying(100)` | No | — | Nombres del docente. |
| `apellidos` | `character varying(100)` | No | — | Apellidos del docente. |
| `correo` | `character varying(254)` | No | — | Dirección de correo del docente. |
| `telefono` | `character varying(20)` | No | — | Número de contacto del docente. |
| `activo` | `boolean` | No | `true` | Indica si está activo. |
| `fecha_creacion` | `timestamp with time zone` | No | Al crear | Momento de creación del registro. |
| `institucion_id` | `bigint` | No | — | FK → `seguimiento_institucion.id` (PROTECT) |

### seguimiento_estudiante

Un estudiante identificado por código del piloto, con estado y asignación académica actual. El historial por ciclo se consulta en las matrículas.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `bigint` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `codigo` | `character varying(30)` | No | — | U. Código estable del estudiante en el piloto. El importador SIMAT asigna la serie E seguida de cinco dígitos. |
| `estado` | `character varying(10)` | No | `ACTIVO` | Estado registrado para esta entidad. Valores de Django: `HABILITADO`, `ACTIVO`, `APROBADO`, `RETIRADO`. |
| `fecha_ingreso` | `date` | Sí | — | Fecha de ingreso del estudiante. |
| `fecha_finalizacion` | `date` | Sí | — | Fecha de finalización del estudiante. |
| `fecha_creacion` | `timestamp with time zone` | No | Al crear | Momento de creación del registro. |
| `aula_id` | `bigint` | Sí | — | FK → `seguimiento_aula.id` (PROTECT). Aula actual del estudiante, si ya fue asignada. |
| `clei_id` | `bigint` | Sí | — | FK → `seguimiento_clei.id` (PROTECT). CLEI actual o reportado del estudiante, si se conoce. |

**Reglas adicionales de PostgreSQL**

- `CHECK ((((estado)::text = 'HABILITADO'::text) OR ((aula_id IS NOT NULL) AND (clei_id IS NOT NULL))))`.

### seguimiento_cargainicialsimat

Una carga inicial del Sistema Integrado de Matrícula (SIMAT) por año. Identifica el archivo comparativo usado.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `anio` | `smallint` | No | — | PK. Año de la carga inicial. |
| `huella_archivo` | `character varying(64)` | No | — | Resumen SHA-256 hexadecimal del archivo comparativo original. |

**Reglas adicionales de PostgreSQL**

- `CHECK ((anio >= 0))`.

### seguimiento_habilitacionsimat

El vínculo de un estudiante habilitado con su fila del comparativo SIMAT y, cuando existe, su referencia en el corte posterior.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `bigint` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `numero_fuente` | `integer` | No | — | Número de fila de negocio (N°) en el comparativo de origen. |
| `zona` | `smallint` | No | — | Número de zona reportado por la fuente SIMAT, sin FK a la zona operativa. |
| `etc` | `character varying(100)` | No | — | Entidad territorial certificada reportada por la fuente. |
| `municipio` | `character varying(150)` | No | — | Nombre del municipio tal como se recibió de la fuente. |
| `carga_id` | `smallint` | No | — | FK → `seguimiento_cargainicialsimat.anio` (PROTECT). Año de la carga inicial a la que pertenece la habilitación. |
| `estudiante_id` | `bigint` | No | — | U · FK → `seguimiento_estudiante.id` (PROTECT) |
| `fecha_corte` | `date` | Sí | — | Fecha del corte territorial conciliado. |
| `ie_sede_origen` | `character varying(250)` | No | — | Institución educativa o sede de origen de la información del corte. |
| `numero_en_corte` | `integer` | Sí | — | N° que identifica la fila del estudiante en ese corte. |
| `punto_focal` | `character varying(200)` | No | — | Punto focal reportado en el corte. |
| `municipio_id` | `character varying(5)` | Sí | — | FK → `seguimiento_municipio.codigo_dane` (PROTECT). Municipio normalizado a partir del territorio reportado. |

**Reglas adicionales de PostgreSQL**

- `UNIQUE (carga_id, fecha_corte, numero_en_corte)`.
- `UNIQUE (carga_id, numero_fuente)`.
- `CHECK ((numero_en_corte >= 0))`.
- `CHECK ((numero_fuente >= 0))`.
- `CHECK ((zona >= 0))`.

### seguimiento_matriculaclei

Un período de matrícula de un estudiante en un CLEI y aula, con estado y fechas propios.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `bigint` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `fecha_inicio` | `date` | No | — | Fecha en que comienza la vigencia. |
| `fecha_fin` | `date` | Sí | — | Última fecha de la vigencia. |
| `estado` | `character varying(15)` | No | `EN_CURSO` | Estado registrado para esta entidad. Valores de Django: `EN_CURSO`, `APROBADA`, `RETIRADA`. |
| `observaciones` | `text` | No | — | Notas registradas sobre la entidad o actuación. |
| `fecha_creacion` | `timestamp with time zone` | No | Al crear | Momento de creación del registro. |
| `aula_id` | `bigint` | No | — | FK → `seguimiento_aula.id` (PROTECT) |
| `clei_id` | `bigint` | No | — | FK → `seguimiento_clei.id` (PROTECT) |
| `estudiante_id` | `bigint` | No | — | FK → `seguimiento_estudiante.id` (PROTECT) |

**Reglas adicionales de PostgreSQL**

- Índice único parcial sobre `(estudiante_id) WHERE ((estado)::text = 'EN_CURSO'::text)`.

### seguimiento_asignaciondocenteclei

Una asignación de docente a un aula y CLEI durante una vigencia.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `bigint` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `fecha_inicio` | `date` | No | — | Fecha en que comienza la vigencia. |
| `fecha_fin` | `date` | Sí | — | Última fecha de la vigencia. |
| `activa` | `boolean` | No | `true` | Indica si está activa. |
| `fecha_creacion` | `timestamp with time zone` | No | Al crear | Momento de creación del registro. |
| `aula_id` | `bigint` | No | — | FK → `seguimiento_aula.id` (PROTECT) |
| `clei_id` | `bigint` | No | — | FK → `seguimiento_clei.id` (PROTECT) |
| `docente_id` | `bigint` | No | — | FK → `seguimiento_docente.id` (PROTECT) |

**Reglas adicionales de PostgreSQL**

- Índice único parcial sobre `(docente_id, aula_id, clei_id) WHERE activa`.

## Clases y asistencia

### seguimiento_horario

Una franja semanal planificada para un aula, CLEI y docente.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `bigint` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `dia_semana` | `integer` | No | — | Día de la semana de la franja planificada. Valores de Django: `0` = Lunes, `1` = Martes, `2` = Miércoles, `3` = Jueves, `4` = Viernes, `5` = Sábado, `6` = Domingo. |
| `hora_inicio` | `time without time zone` | No | — | Hora local a la que empieza la franja. |
| `hora_fin` | `time without time zone` | No | — | Hora local a la que termina la franja. |
| `activo` | `boolean` | No | `true` | Indica si está activo. |
| `fecha_creacion` | `timestamp with time zone` | No | Al crear | Momento de creación del registro. |
| `aula_id` | `bigint` | No | — | FK → `seguimiento_aula.id` (PROTECT) |
| `clei_id` | `bigint` | No | — | FK → `seguimiento_clei.id` (PROTECT) |
| `docente_id` | `bigint` | No | — | FK → `seguimiento_docente.id` (PROTECT) |

### seguimiento_sesionclase

Una clase fechada de un grupo y un docente, con horas y estado propios. Puede existir sin horario semanal.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `bigint` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `fecha` | `date` | No | — | Fecha de la sesión de clase. |
| `hora_inicio` | `time without time zone` | No | — | Hora local a la que empieza la franja. |
| `hora_fin` | `time without time zone` | No | — | Hora local a la que termina la franja. |
| `estado` | `character varying(15)` | No | `PROGRAMADA` | Estado registrado para esta entidad. Valores de Django: `PROGRAMADA`, `REALIZADA`, `CANCELADA`, `REPROGRAMADA`. |
| `observaciones` | `text` | No | — | Notas registradas sobre la entidad o actuación. |
| `fecha_creacion` | `timestamp with time zone` | No | Al crear | Momento de creación del registro. |
| `fecha_actualizacion` | `timestamp with time zone` | No | Al guardar | Momento de la última actualización registrada. |
| `horario_id` | `bigint` | Sí | — | FK → `seguimiento_horario.id` (PROTECT). Franja semanal de origen, cuando la clase proviene de una planificación. |
| `aula_id` | `bigint` | No | — | FK → `seguimiento_aula.id` (PROTECT) |
| `clei_id` | `bigint` | No | — | FK → `seguimiento_clei.id` (PROTECT) |
| `docente_id` | `bigint` | No | — | FK → `seguimiento_docente.id` (PROTECT) |
| `asignacion_id` | `bigint` | Sí | — | FK → `seguimiento_asignaciondocenteclei.id` (PROTECT). Asignación docente vinculada a la sesión, cuando consta. |

**Reglas adicionales de PostgreSQL**

- `CHECK ((hora_fin > hora_inicio))`.
- `UNIQUE (aula_id, clei_id, docente_id, fecha, hora_inicio)`.

### seguimiento_asistencia

La marca de presencia o ausencia de un estudiante en una sesión. Solo puede haber una por pareja estudiante–sesión.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `bigint` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `estado` | `character varying(10)` | No | — | Marca de asistencia original que se conserva al revalidar una ausencia. Valores de Django: `PRESENTE`, `AUSENTE`. |
| `fecha_registro` | `timestamp with time zone` | No | Al crear | Momento en que se guardó el registro. |
| `estudiante_id` | `bigint` | No | — | FK → `seguimiento_estudiante.id` (PROTECT) |
| `sesion_id` | `bigint` | No | — | FK → `seguimiento_sesionclase.id` (PROTECT) |
| `matricula_id` | `bigint` | Sí | — | FK → `seguimiento_matriculaclei.id` (PROTECT). Matrícula a la que se imputan las horas de esta asistencia. Admite histórico sin vincular. |

**Reglas adicionales de PostgreSQL**

- `UNIQUE (estudiante_id, sesion_id)`.

### seguimiento_revalidacionasistencia

Una decisión documentada sobre una inasistencia. Distingue al autorizador de la persona usuaria que registra la decisión.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `bigint` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `decision` | `character varying(10)` | No | — | Resultado de la revalidación. Valores de Django: `APROBADA`, `RECHAZADA`. |
| `tipo_autorizador` | `character varying(15)` | No | — | Rol bajo el cual se autoriza o rechaza la revalidación. Valores de Django: `DOCENTE`, `COORDINADOR`. |
| `autorizado_por` | `character varying(150)` | No | — | Nombre o identificación textual del autorizador. |
| `motivo` | `text` | No | — | Justificación de la decisión. |
| `fecha_decision` | `date` | No | — | Fecha a la que corresponde la decisión de revalidación. |
| `fecha_registro` | `timestamp with time zone` | No | Al crear | Momento en que se guardó el registro. |
| `asistencia_id` | `bigint` | No | — | FK → `seguimiento_asistencia.id` (PROTECT) |
| `registrado_por_id` | `integer` | No | — | FK → `auth_user.id` (PROTECT). Cuenta de Django que registró la decisión. |

## Recepción de KoboToolbox

### seguimiento_formulariokobo

La configuración de un formulario Kobo autorizado para un grupo, docente y formato.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `bigint` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `formulario_uid` | `character varying(100)` | No | — | U. Identificador externo del formulario en KoboToolbox. |
| `activo` | `boolean` | No | `true` | Indica si está activo. |
| `fecha_creacion` | `timestamp with time zone` | No | Al crear | Momento de creación del registro. |
| `fecha_actualizacion` | `timestamp with time zone` | No | Al guardar | Momento de la última actualización registrada. |
| `aula_id` | `bigint` | No | — | FK → `seguimiento_aula.id` (PROTECT) |
| `clei_id` | `bigint` | No | — | FK → `seguimiento_clei.id` (PROTECT) |
| `docente_id` | `bigint` | No | — | FK → `seguimiento_docente.id` (PROTECT) |
| `formato` | `character varying(20)` | No | `INDIVIDUAL` | Contrato de captura de la asistencia en el formulario. Valores de Django: `INDIVIDUAL`, `GRUPAL_V1`. |

### seguimiento_campoasistenciakobo

El mapeo de una pregunta de asistencia de un formulario grupal al estudiante que representa.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `bigint` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `campo` | `character varying(100)` | No | — | Nombre técnico de la pregunta de asistencia vinculada al estudiante. |
| `estudiante_id` | `bigint` | No | — | FK → `seguimiento_estudiante.id` (PROTECT) |
| `formulario_id` | `bigint` | No | — | FK → `seguimiento_formulariokobo.id` (CASCADE) |

**Reglas adicionales de PostgreSQL**

- `UNIQUE (formulario_id, campo)`.
- `UNIQUE (formulario_id, estudiante_id)`.

### seguimiento_registroimportacionkobo

El resultado del procesamiento de un envío Kobo, identificado por el UID del formulario y el ID del envío.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `bigint` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `formulario_uid` | `character varying(100)` | No | — | UID externo que identifica el formulario de origen. La relación con la configuración es por valor. |
| `envio_id` | `bigint` | No | — | Identificador numérico asignado por Kobo al envío dentro del formulario. |
| `envio_uuid` | `character varying(100)` | No | — | Identificador alternativo del envío informado por Kobo. |
| `estado` | `character varying(10)` | No | — | Estado registrado para esta entidad. Valores de Django: `CREADA`, `EXISTENTE`, `ERROR`. |
| `detalle_error` | `text` | No | — | Descripción del error de procesamiento. |
| `fecha_procesamiento` | `timestamp with time zone` | No | Al crear | Momento en que se registró el resultado de importación. |
| `asistencia_id` | `bigint` | Sí | — | FK → `seguimiento_asistencia.id` (PROTECT). Marca individual histórica. En un envío grupal la relación se consulta en los detalles. |
| `formato` | `character varying(20)` | No | `INDIVIDUAL` | Contrato de captura de la asistencia en el formulario. Valores de Django: `INDIVIDUAL`, `GRUPAL_V1`. |

**Reglas adicionales de PostgreSQL**

- `UNIQUE (formulario_uid, envio_id)`.

### seguimiento_detalleimportacionkobo

La asociación entre un envío procesado y una asistencia concreta, con el nombre del campo de origen cuando se conoce.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `bigint` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `campo_formulario` | `character varying(100)` | No | — | Nombre de la pregunta que originó la marca de asistencia. |
| `asistencia_id` | `bigint` | No | — | FK → `seguimiento_asistencia.id` (PROTECT) |
| `importacion_id` | `bigint` | No | — | FK → `seguimiento_registroimportacionkobo.id` (CASCADE) |

**Reglas adicionales de PostgreSQL**

- `UNIQUE (importacion_id, asistencia_id)`.

## Alertas, seguimiento y correo

### seguimiento_alerta

Una alerta histórica del estudiante con el nivel y el número de ausencias que motivaron su generación.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `bigint` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `nivel` | `character varying(10)` | No | — | Nivel de riesgo al generar la alerta histórica. Valores de Django: `TEMPRANA`, `AMARILLA`, `ROJA`. |
| `estado` | `character varying(15)` | No | `ABIERTA` | Estado registrado para esta entidad. Valores de Django: `ABIERTA`, `EN_SEGUIMIENTO`, `CERRADA`. |
| `cantidad_ausencias` | `integer` | No | — | Conteo de ausencias que motivó esta alerta. |
| `descripcion` | `text` | No | — | Descripción de la entidad o del evento. |
| `fecha_generacion` | `timestamp with time zone` | No | Al crear | Momento de generación de la alerta. |
| `fecha_cierre` | `timestamp with time zone` | Sí | — | Momento en que se cerró el registro. |
| `estudiante_id` | `bigint` | No | — | FK → `seguimiento_estudiante.id` (PROTECT) |

**Reglas adicionales de PostgreSQL**

- `CHECK ((cantidad_ausencias >= 0))`.

### seguimiento_seguimiento

Una actuación de seguimiento sobre una alerta histórica, con responsable y fecha.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `bigint` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `responsable` | `character varying(150)` | No | — | Identificación textual de quien realizó el seguimiento. |
| `accion_realizada` | `text` | No | — | Actuación realizada sobre la alerta. |
| `observaciones` | `text` | No | — | Notas registradas sobre la entidad o actuación. |
| `fecha_seguimiento` | `timestamp with time zone` | No | — | Momento en que se realizó la actuación. |
| `fecha_registro` | `timestamp with time zone` | No | Al crear | Momento en que se guardó el registro. |
| `alerta_id` | `bigint` | No | — | FK → `seguimiento_alerta.id` (PROTECT). Alerta histórica sobre la que se realizó la actuación. |

### seguimiento_casoalerta

Un expediente de riesgo de un estudiante con estado operativo, nivel actual y conteo de ausencias efectivas.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `bigint` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `nivel_actual` | `character varying(10)` | Sí | — | Nivel de riesgo vigente en el último cálculo del caso. Valores de Django: `TEMPRANA`, `AMARILLA`, `ROJA`. |
| `ausencias_efectivas` | `integer` | No | `0` | Conteo del último cálculo de ausencias que siguen computando para riesgo. |
| `estado` | `character varying(15)` | No | `ABIERTA` | Estado registrado para esta entidad. Valores de Django: `ABIERTA`, `EN_SEGUIMIENTO`, `CERRADA`. |
| `fecha_apertura` | `timestamp with time zone` | No | Al crear | Momento de apertura del caso. |
| `fecha_actualizacion` | `timestamp with time zone` | No | Al guardar | Momento de la última actualización registrada. |
| `fecha_cierre` | `timestamp with time zone` | Sí | — | Momento en que se cerró el registro. |
| `observaciones` | `text` | No | — | Notas registradas sobre la entidad o actuación. |
| `estudiante_id` | `bigint` | No | — | FK → `seguimiento_estudiante.id` (PROTECT) |

**Reglas adicionales de PostgreSQL**

- `CHECK ((ausencias_efectivas >= 0))`.
- Índice único parcial sobre `(estudiante_id) WHERE ((estado)::text = ANY ((ARRAY['ABIERTA'::character varying, 'EN_SEGUIMIENTO'::character varying])::text[]))`.

### seguimiento_notificacionausencia

Un aviso de ausencia para un destinatario. Conserva el mensaje, el estado de envío y la referencia original de la asistencia.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `bigint` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `asistencia_referencia` | `bigint` | No | — | ID histórico de la asistencia. Se conserva aunque se elimine el vínculo opcional. |
| `destinatario` | `character varying(254)` | No | — | Dirección de correo a la que se dirige el aviso. |
| `asunto` | `character varying(255)` | No | — | Asunto preparado para el correo. |
| `cuerpo` | `text` | No | — | Texto preparado para el correo. |
| `estado` | `character varying(12)` | No | `PENDIENTE` | Estado global del aviso. ENVIADA significa aceptación por SMTP. Valores de Django: `PENDIENTE`, `ENVIANDO`, `ENVIADA`, `FALLIDA`, `INCIERTA`, `OMITIDA`, `BLOQUEADA`. |
| `origen` | `character varying(30)` | No | `AUTOMATICA` | Proceso que originó el aviso, por ejemplo AUTOMATICA o RECUPERACION_HISTORICA. |
| `identificador` | `uuid` | No | `uuid4()` | U. UUID único del aviso. |
| `intentos` | `integer` | No | `0` | Número de intentos de envío registrados. |
| `ultimo_error` | `character varying(100)` | No | — | Tipo de error o motivo de bloqueo más reciente. |
| `fecha_creacion` | `timestamp with time zone` | No | Al crear | Momento de creación del registro. |
| `fecha_actualizacion` | `timestamp with time zone` | No | Al guardar | Momento de la última actualización registrada. |
| `fecha_envio` | `timestamp with time zone` | Sí | — | Momento registrado al confirmar la aceptación por SMTP. |
| `asistencia_id` | `bigint` | Sí | — | FK → `seguimiento_asistencia.id` (SET_NULL) |
| `caso_id` | `bigint` | Sí | — | FK → `seguimiento_casoalerta.id` (SET_NULL) |

**Reglas adicionales de PostgreSQL**

- `UNIQUE (asistencia_referencia, destinatario)`.
- `CHECK ((asistencia_referencia >= 0))`.
- `CHECK ((intentos >= 0))`.

### seguimiento_intentonotificacionausencia

Un intento numerado de enviar un aviso, con su fase y resultado SMTP.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `bigint` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `numero` | `integer` | No | — | Número del intento dentro de la notificación. |
| `estado` | `character varying(12)` | No | — | Estado del intento concreto durante el envío o al concluir. |
| `fase` | `character varying(20)` | No | — | Fase alcanzada en el intento, como CONEXION o ENVIO. |
| `tipo_error` | `character varying(100)` | No | — | Tipo de error registrado por el transportador. |
| `codigo_smtp` | `smallint` | Sí | — | Código numérico de respuesta SMTP cuando está disponible. |
| `fecha_inicio` | `timestamp with time zone` | No | Al crear | Momento en que comenzó el intento de envío. |
| `fecha_fin` | `timestamp with time zone` | Sí | — | Momento en que terminó el intento de envío. |
| `notificacion_id` | `bigint` | No | — | FK → `seguimiento_notificacionausencia.id` (CASCADE) |

**Reglas adicionales de PostgreSQL**

- `UNIQUE (notificacion_id, numero)`.
- `CHECK ((codigo_smtp >= 0))`.
- `CHECK ((numero >= 0))`.

## Administración de Django

### auth_user

Una cuenta de usuario de Django. Sus permisos permiten identificar al operador de acciones administrativas.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `integer` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `password` | `character varying(128)` | No | — | Representación de contraseña gestionada por Django. |
| `last_login` | `timestamp with time zone` | Sí | — | Momento del último inicio de sesión registrado. |
| `is_superuser` | `boolean` | No | `false` | Indicador de acceso con todos los permisos de Django. |
| `username` | `character varying(150)` | No | — | U. Identificador de la cuenta para autenticación. |
| `first_name` | `character varying(150)` | No | — | Nombre de la persona usuaria. |
| `last_name` | `character varying(150)` | No | — | Apellido de la persona usuaria. |
| `email` | `character varying(254)` | No | — | Dirección de correo de la cuenta. |
| `is_staff` | `boolean` | No | `false` | Indicador de acceso al sitio de administración. |
| `is_active` | `boolean` | No | `true` | Indicador de cuenta habilitada. |
| `date_joined` | `timestamp with time zone` | No | `now()` | Momento de alta de la cuenta. |

### auth_group

Un grupo de usuarios al que pueden asignarse permisos.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `integer` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `name` | `character varying(150)` | No | — | U. Nombre del grupo de autorización. |

### django_content_type

La identificación de un tipo de objeto por aplicación y modelo.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `integer` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `app_label` | `character varying(100)` | No | — | Etiqueta de la aplicación Django. |
| `model` | `character varying(100)` | No | — | Nombre del modelo dentro de la aplicación. |

**Reglas adicionales de PostgreSQL**

- `UNIQUE (app_label, model)`.

### auth_permission

Un permiso asociado a un tipo de contenido de Django.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `integer` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `name` | `character varying(255)` | No | — | Nombre legible del permiso. |
| `content_type_id` | `integer` | No | — | FK → `django_content_type.id` (CASCADE) |
| `codename` | `character varying(100)` | No | — | Código con el que se comprueba el permiso. |

**Reglas adicionales de PostgreSQL**

- `UNIQUE (content_type_id, codename)`.

### auth_group_permissions

La concesión de un permiso a un grupo.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `bigint` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `group_id` | `integer` | No | — | FK → `auth_group.id` (CASCADE) |
| `permission_id` | `integer` | No | — | FK → `auth_permission.id` (CASCADE) |

**Reglas adicionales de PostgreSQL**

- `UNIQUE (group_id, permission_id)`.

### auth_user_groups

La pertenencia de una cuenta a un grupo.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `bigint` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `user_id` | `integer` | No | — | FK → `auth_user.id` (CASCADE) |
| `group_id` | `integer` | No | — | FK → `auth_group.id` (CASCADE) |

**Reglas adicionales de PostgreSQL**

- `UNIQUE (user_id, group_id)`.

### auth_user_user_permissions

La concesión directa de un permiso a una cuenta.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `bigint` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `user_id` | `integer` | No | — | FK → `auth_user.id` (CASCADE) |
| `permission_id` | `integer` | No | — | FK → `auth_permission.id` (CASCADE) |

**Reglas adicionales de PostgreSQL**

- `UNIQUE (user_id, permission_id)`.

### django_admin_log

Una acción registrada por la administración de Django sobre un objeto.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `integer` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `action_time` | `timestamp with time zone` | No | `now()` | Momento de la acción administrativa. |
| `object_id` | `text` | Sí | — | Identificador del objeto afectado, guardado como texto. |
| `object_repr` | `character varying(200)` | No | — | Representación textual del objeto en el momento de la acción. |
| `action_flag` | `smallint` | No | — | Tipo de acción administrativa (1 alta, 2 modificación, 3 eliminación). Valores de Django: `1` = Addition, `2` = Change, `3` = Deletion. |
| `change_message` | `text` | No | — | Detalle del cambio que registró la administración. |
| `content_type_id` | `integer` | Sí | — | FK → `django_content_type.id` (SET_NULL) |
| `user_id` | `integer` | No | — | FK → `auth_user.id` (CASCADE) |

**Reglas adicionales de PostgreSQL**

- `CHECK ((action_flag >= 0))`.

### django_session

Una sesión de usuario gestionada por el backend de sesiones de Django.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `session_key` | `character varying(40)` | No | — | PK. Clave de la sesión de Django. |
| `session_data` | `text` | No | — | Contenido de sesión serializado por Django. |
| `expire_date` | `timestamp with time zone` | No | — | Momento de vencimiento de la sesión. |

### django_migrations

La constancia de aplicación de una migración a la base.

| Columna | Tipo PostgreSQL | NULL | Inicial | Significado y claves |
|---|---|:---:|---|---|
| `id` | `bigint` | No | Identidad SQL | PK. Identificador interno de la fila. |
| `app` | `character varying(255)` | No | — | Etiqueta de la aplicación propietaria de la migración. |
| `name` | `character varying(255)` | No | — | Nombre de la migración dentro de la aplicación. |
| `applied` | `timestamp with time zone` | No | `now()` | Momento en que se registró la aplicación de la migración. |
