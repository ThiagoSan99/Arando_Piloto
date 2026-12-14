# Modelo de referencia del piloto Arando

**Línea base anterior a la reestructuración · 5 de diciembre de 2026**

El piloto Django registra la trayectoria de cada estudiante desde la habilitación SIMAT hasta la matrícula, las clases y las actuaciones por inasistencia. La unidad académica del seguimiento diario es **un estudiante en una sesión de clase**. Una respuesta grupal de Kobo puede producir varias marcas de asistencia y una ausencia puede generar varios intentos de correo. Para contar estudiantes, sesiones o ausencias hay que mantener esas unidades separadas.

| Alcance comprobado | Referencia |
|---|---|
| Origen | Base local `arando_db`, esquema `public`, PostgreSQL 18.6 |
| Versión de la aplicación | Backend Django en `Arando_p`, con las 33 migraciones de `seguimiento` aplicadas hasta `0033_vincular_municipios_corte` |
| Estructura | 26 tablas de negocio y 10 de infraestructura Django, 248 columnas, 36 claves primarias y 54 claves foráneas |
| Integridad adicional | 30 restricciones de unicidad, 15 comprobaciones SQL y 3 índices únicos parciales. El esquema contiene 137 índices en total, incluidos los que respaldan claves |
| Fuentes | Catálogos y DDL obtenidos en la misma instantánea de lectura. Los dominios de Django y los cálculos se contrastaron con los modelos, el importador y los servicios del piloto |

La adaptación Node.js/Sequelize de la carpeta `universidad` tiene su propio modelo. El origen documentado aquí es el backend Django identificado en el [README del piloto](../README.md).

Para buscar un campo, consultar su nulabilidad o encontrar su clave de destino, abre el [diccionario por tabla](diccionario_datos_piloto_2026-12-05.md). Para comparar nombres físicos, índices, restricciones y secuencias, usa el [DDL de PostgreSQL](esquema_piloto_2026-12-05.sql). El DDL contiene estructura y omite filas, propietarios y permisos. Por tanto, los municipios del catálogo, los usuarios, los mapeos Kobo y el historial de migraciones requieren sus propios registros si se traslada una instalación.

El archivo SQL conserva la instrucción `CREATE SCHEMA public` emitida por `pg_dump`. Para reproducirlo en una base de pruebas vacía que ya tenga ese esquema, ajustar esa instrucción a `CREATE SCHEMA IF NOT EXISTS public` en la copia de trabajo.

## Cómo leer los diagramas

Cada línea se lee de izquierda a derecha como **entidad referenciada → tabla que guarda la FK**. La etiqueta indica la columna física de esa tabla. En el extremo del padre, dos barras significan exactamente uno y un círculo con barra permite cero o uno. En el extremo del hijo, un círculo con pata de cuervo indica de cero a muchos. Se usa el nombre del modelo Django para facilitar la lectura. Las 54 relaciones físicas están repartidas según la tabla que contiene la FK.

## Organización y territorio

Proyecto y departamento convergen en zona. La institución pertenece a una zona y el aula pertenece a una institución. El catálogo municipal sigue otra ruta: departamento → municipio. En institución y habilitación SIMAT coexisten el texto `municipio` y la FK opcional `municipio_id`, llamada `municipio_catalogo` en Django. Esta FK apunta a `codigo_dane`, una PK textual de cinco dígitos. Conviene conservar el texto recibido incluso cuando se conoce el código.

```mermaid
erDiagram
    Institucion ||..o{ Aula : institucion_id
    Municipio |o..o{ Institucion : municipio_id
    Zona ||..o{ Institucion : zona_id
    Departamento ||..o{ Municipio : departamento_id
    Departamento ||..o{ Zona : departamento_id
    Proyecto ||..o{ Zona : proyecto_id
```

## Población y trayectoria académica

La habilitación acredita una fila de la fuente. La matrícula establece el vínculo académico con aula, CLEI y fechas. Un estudiante `HABILITADO` puede carecer de aula o CLEI. Para los demás estados, PostgreSQL exige ambos campos. Un estudiante puede tener varias matrículas históricas y como máximo una `EN_CURSO`. La asignación docente tiene otra vigencia y solo admite una fila activa por docente, aula y CLEI.

El importador SIMAT emite el código de estudiante de la serie `E` y cinco dígitos. La carga usa el año como PK y la huella SHA-256 del comparativo. La habilitación es única por estudiante y por pareja carga–N° de fuente. El corte posterior tiene fecha y N° propios. La zona numérica, el punto focal y la IE/sede reportados por SIMAT son datos de procedencia. La asignación real a institución y aula se obtiene de las relaciones académicas.

```mermaid
erDiagram
    Aula ||..o{ AsignacionDocenteCLEI : aula_id
    CLEI ||..o{ AsignacionDocenteCLEI : clei_id
    Docente ||..o{ AsignacionDocenteCLEI : docente_id
    Institucion ||..o{ Docente : institucion_id
    Aula |o..o{ Estudiante : aula_id
    CLEI |o..o{ Estudiante : clei_id
    CargaInicialSIMAT ||..o{ HabilitacionSIMAT : carga_id
    Estudiante ||..o| HabilitacionSIMAT : estudiante_id
    Municipio |o..o{ HabilitacionSIMAT : municipio_id
    Aula ||..o{ MatriculaCLEI : aula_id
    CLEI ||..o{ MatriculaCLEI : clei_id
    Estudiante ||..o{ MatriculaCLEI : estudiante_id
```

## Clases y asistencia

El horario representa la planificación semanal. La sesión conserva aula, CLEI, docente, fecha e intervalo efectivos aunque falten horario o asignación. PostgreSQL exige que el fin sea posterior al inicio y hace única la combinación aula–CLEI–docente–fecha–hora de inicio.

El importador coteja el grupo y las vigencias para la fecha de clase. En el flujo con formulario configurado busca una asignación activa y una matrícula `EN_CURSO`, con inicio y fin inclusivos cuando hay fin. La validación de la aplicación exige una sesión `REALIZADA` para registrar asistencia. La pareja estudiante–sesión es única en PostgreSQL. El enlace de la asistencia a matrícula es opcional en el histórico.

La revalidación documenta una decisión sobre una ausencia. Conserva la marca original `AUSENTE`, el rol y nombre del autorizador y la cuenta Django que registró la decisión. Puede haber más de una decisión sobre una asistencia.

```mermaid
erDiagram
    Estudiante ||..o{ Asistencia : estudiante_id
    MatriculaCLEI |o..o{ Asistencia : matricula_id
    SesionClase ||..o{ Asistencia : sesion_id
    Aula ||..o{ Horario : aula_id
    CLEI ||..o{ Horario : clei_id
    Docente ||..o{ Horario : docente_id
    Asistencia ||..o{ RevalidacionAsistencia : asistencia_id
    auth_user ||..o{ RevalidacionAsistencia : registrado_por_id
    AsignacionDocenteCLEI |o..o{ SesionClase : asignacion_id
    Docente ||..o{ SesionClase : docente_id
    Horario |o..o{ SesionClase : horario_id
    Aula ||..o{ SesionClase : aula_id
    CLEI ||..o{ SesionClase : clei_id
```

## Recepción de KoboToolbox

El formulario fija el docente, el aula, el CLEI y el formato autorizado. En `GRUPAL_V1`, cada pregunta se mapea explícitamente a un estudiante y se exige el conjunto completo de preguntas configuradas. Un estudiante ajeno al mapeo queda sin marca en ese envío.

La clave externa del envío es `(formulario_uid, envio_id)`. El UID del registro de importación es texto, sin FK a la configuración. El vínculo completo con asistencias pasa por `DetalleImportacionKobo`. En registros individuales también puede existir `RegistroImportacionKobo.asistencia_id`. En los grupales esa columna queda nula. Para reconstruir el origen de todas las marcas, usar los detalles. Sumar el enlace individual a los detalles duplicaría el histórico que ya tiene ambos.

Un envío autorizado puede crear una sesión realizada o confirmar una programada compatible. El importador conserva el resultado de un envío repetido y rechaza una marca que contradiga una asistencia existente. La sesión, las asistencias y los detalles grupales se escriben en una transacción.

```mermaid
erDiagram
    Estudiante ||..o{ CampoAsistenciaKobo : estudiante_id
    FormularioKobo ||..o{ CampoAsistenciaKobo : formulario_id
    Asistencia ||..o{ DetalleImportacionKobo : asistencia_id
    RegistroImportacionKobo ||..o{ DetalleImportacionKobo : importacion_id
    Aula ||..o{ FormularioKobo : aula_id
    CLEI ||..o{ FormularioKobo : clei_id
    Docente ||..o{ FormularioKobo : docente_id
    Asistencia |o..o{ RegistroImportacionKobo : asistencia_id
```

## Alertas, seguimiento y correo

La alerta histórica conserva el nivel y el número de ausencias con los que se generó. Cada actuación de `Seguimiento` referencia esa alerta. El expediente `CasoAlerta` referencia al estudiante y resume el riesgo vigente. Un índice parcial permite un solo caso `ABIERTA` o `EN_SEGUIMIENTO` por estudiante. Los dos recorridos se unen por estudiante y no existe una FK directa de la actuación al caso.

Una notificación conserva el ID original de asistencia en `asistencia_referencia`. La pareja de esa referencia y el destinatario es única. Al eliminar desde Django la asistencia o el caso vinculado, sus FK en la notificación pueden quedar nulas. El mensaje conserva su UUID y el historial de intentos numerados. `ENVIADA` indica aceptación por el servidor SMTP y `INCIERTA` requiere revisar el intento antes de repetirlo.

```mermaid
erDiagram
    Estudiante ||..o{ Alerta : estudiante_id
    Estudiante ||..o{ CasoAlerta : estudiante_id
    NotificacionAusencia ||..o{ IntentoNotificacionAusencia : notificacion_id
    Asistencia |o..o{ NotificacionAusencia : asistencia_id
    CasoAlerta |o..o{ NotificacionAusencia : caso_id
    Alerta ||..o{ Seguimiento : alerta_id
```

## Administración de Django

Las tablas de autenticación, grupos y permisos sostienen las cuentas que aparecen en revalidaciones y en el registro de administración. `django_migrations` conserva el estado del despliegue. `django_session` conserva sesiones de usuario. Ambas quedan sin relaciones físicas con las demás tablas del diagrama.

```mermaid
erDiagram
    auth_permission ||..o{ auth_group_permissions : permission_id
    auth_group ||..o{ auth_group_permissions : group_id
    django_content_type ||..o{ auth_permission : content_type_id
    auth_group ||..o{ auth_user_groups : group_id
    auth_user ||..o{ auth_user_groups : user_id
    auth_permission ||..o{ auth_user_user_permissions : permission_id
    auth_user ||..o{ auth_user_user_permissions : user_id
    django_content_type |o..o{ django_admin_log : content_type_id
    auth_user ||..o{ django_admin_log : user_id
    django_migrations
    django_session
```

## Reglas para reproducir los indicadores

| Indicador | Unidad y cálculo del piloto |
|---|---|
| Asistencia porcentual del estudiante | Marcas `PRESENTE` divididas por todas las marcas del estudiante en sesiones `REALIZADA`, multiplicado por 100 y redondeado a dos decimales. Devuelve cero si no hay marcas. Una revalidación conserva la marca original. |
| Horas presenciales cumplidas | Por matrícula, contar sesiones realizadas distintas con presencia o con ausencia que tenga alguna revalidación aprobada. Cada sesión reconocida aporta **5 horas académicas**, independientemente de la duración de reloj. Una asistencia sin FK de matrícula queda fuera del cálculo por matrícula. |
| Cumplimiento de horas presenciales | Horas cumplidas divididas por la meta presencial del CLEI, multiplicado por 100 y redondeado a dos decimales. Con meta cero devuelve cero. Las horas pendientes tienen mínimo cero. |
| Ausencias históricas y efectivas | Por estudiante, contar las marcas ausentes en sesiones realizadas. Las históricas incluyen las revalidadas. Las efectivas excluyen las que tengan alguna revalidación aprobada. Cerrar un caso mantiene el conteo acumulado. |
| Nivel de riesgo | Con cero ausencias efectivas no se asigna nivel. Una da `TEMPRANA`, dos dan `AMARILLA` y tres o más dan `ROJA`. |

Por ejemplo, un estudiante con dos marcas en sesiones realizadas de la misma matrícula, una presente y una ausente con revalidación aprobada, tiene **50 % de asistencia original, 10 horas reconocidas y cero ausencias efectivas**. Este caso permite comprobar que los tres indicadores conservan su significado tras la reestructuración.

## Conciliación con el nuevo piloto

| Al trasladar | Referencias que deben viajar juntas | Comprobación de equivalencia |
|---|---|---|
| Territorio y población | Código de estudiante, año y huella de carga, ambos números de fuente, texto territorial y código DIVIPOLA | Cada habilitación sigue apuntando al mismo estudiante. Los códigos conservan sus ceros y se pueden distinguir habilitados pendientes de matrícula. |
| Trayectoria y clases | Historial de matrículas y asignaciones, sus fechas, la clave compuesta de sesión y el contexto propio de la clase | Cada marca conserva estudiante y sesión, incluso si faltan horario o matrícula históricos. Comparar sesiones distintas y horas reconocidas por matrícula. |
| Formularios e importaciones | Códigos Kobo, UID de formulario, nombre técnico de la pregunta, ID del envío y detalles | Al agrupar por UID e ID de envío se recupera el mismo conjunto de estudiantes y marcas. Un envío repetido conserva la misma cantidad de asistencias. |
| Seguimiento del riesgo | Marcas originales, decisiones, autorizadores, cuentas que registraron, alertas históricas y casos activos | Comparar por estudiante los conteos de ausencias históricas y efectivas, el nivel de riesgo y el caso abierto. |
| Correo | UUID del aviso, referencia histórica de la asistencia, destinatario e intentos | Cada aviso conserva todos sus intentos en orden. Los avisos ya aceptados por SMTP mantienen su estado al trasladar el historial. |

Cuando cambien las claves internas en el destino, conservar una correspondencia de IDs por tabla. En particular, `asistencia_referencia` guarda un número fuera de la FK y el UID de importación enlaza por valor. Una migración que siga solo las claves foráneas omitiría ambos vínculos.

**Fuentes de las reglas de aplicación.** [Modelos y validaciones](../seguimiento/models.py) · [Cálculos de horas, ausencias y riesgo](../seguimiento/services.py) · [Procesamiento Kobo](../seguimiento/kobo_importador.py) · [Notificaciones e intentos](../seguimiento/correo_persistente.py) · [Carga inicial SIMAT](../seguimiento/management/commands/importar_habilitados_2026.py) · [Conciliación del corte](../seguimiento/management/commands/actualizar_corte_20261123.py).
